import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Online Shopping System - Assignment 2 Design Pattern Code Samples
 * -----------------------------------------------------------------
 * This single Java file combines the code samples for all five modules.
 * It is intended for Section 5.6 Logical Viewpoint of the SDD report.
 *
 * Important:
 * - The code is focused on design pattern demonstration, not full production implementation.
 * - Each module contains one creational pattern, one structural pattern, and one behavioral pattern.
 * - Comments are included to show traceability from UML classes/use cases to implementation code.
 */
public class OnlineShoppingPatternSamples {

    // ============================================================
    // MODULE 1: USER AUTHENTICATION & IDENTITY SERVICE
    // Patterns:
    // 1. Creational  - Factory Method: TokenFactory creates token objects.
    // 2. Structural  - Facade: AuthFacade provides a simple interface to AuthService.
    // 3. Behavioral  - Strategy: PasswordHashStrategy supports different hashing methods.
    // Related use cases: Register, Login, Refresh Token, Reset Password, Logout.
    // ============================================================
    static class Module1Authentication {

        enum UserStatus { PENDING_VERIFICATION, ACTIVE, LOCKED, DEACTIVATED }
        enum UserRole { CUSTOMER, ADMIN, SUPPORT }

        static class User {
            private final UUID userId = UUID.randomUUID();
            private final String name;
            private final String email;
            private String passwordHash;
            private UserStatus status = UserStatus.PENDING_VERIFICATION;
            private final UserRole role;

            public User(String name, String email, String passwordHash, UserRole role) {
                this.name = name;
                this.email = email;
                this.passwordHash = passwordHash;
                this.role = role;
            }

            public UUID getUserId() { return userId; }
            public String getEmail() { return email; }
            public UserStatus getStatus() { return status; }
            public void activate() { this.status = UserStatus.ACTIVE; }
            public void lock() { this.status = UserStatus.LOCKED; }
            public void changePassword(String newPasswordHash) { this.passwordHash = newPasswordHash; }
        }

        // Domain token hierarchy from authentication UML.
        abstract static class AbstractToken {
            protected final UUID tokenId = UUID.randomUUID();
            protected final UUID userId;
            protected final String tokenHash;
            protected final LocalDateTime expiresAt;

            public AbstractToken(UUID userId, int minutesToExpire) {
                this.userId = userId;
                this.tokenHash = UUID.randomUUID().toString();
                this.expiresAt = LocalDateTime.now().plusMinutes(minutesToExpire);
            }

            public boolean isExpired() {
                return LocalDateTime.now().isAfter(expiresAt);
            }
        }

        static class RefreshToken extends AbstractToken {
            private boolean revoked = false;
            public RefreshToken(UUID userId) { super(userId, 1440); }
            public void revoke() { revoked = true; }
            public boolean isRevoked() { return revoked; }
        }

        static class PasswordResetToken extends AbstractToken {
            private boolean used = false;
            public PasswordResetToken(UUID userId) { super(userId, 15); }
            public boolean validate() { return !used && !isExpired(); }
            public void markUsed() { used = true; }
        }

        static class EmailVerificationToken extends AbstractToken {
            public EmailVerificationToken(UUID userId) { super(userId, 60); }
            public boolean verify() { return !isExpired(); }
        }

        static class TokenPair {
            private final String accessToken;
            private final RefreshToken refreshToken;
            private final int expiresIn;
            public TokenPair(String accessToken, RefreshToken refreshToken, int expiresIn) {
                this.accessToken = accessToken;
                this.refreshToken = refreshToken;
                this.expiresIn = expiresIn;
            }
        }

        // Creational Pattern: Factory Method.
        // This factory centralizes token creation instead of spreading new token logic across AuthService.
        static class TokenFactory {
            public static AbstractToken createToken(String type, UUID userId) {
                if (type.equalsIgnoreCase("REFRESH")) return new RefreshToken(userId);
                if (type.equalsIgnoreCase("RESET")) return new PasswordResetToken(userId);
                if (type.equalsIgnoreCase("EMAIL_VERIFICATION")) return new EmailVerificationToken(userId);
                throw new IllegalArgumentException("Unsupported token type");
            }
        }

        // Behavioral Pattern: Strategy.
        // The password hashing algorithm can be replaced without changing AuthService.
        interface PasswordHashStrategy {
            String hash(String rawPassword);
            boolean matches(String rawPassword, String hashedPassword);
        }

        static class BasicHashStrategy implements PasswordHashStrategy {
            public String hash(String rawPassword) { return "HASHED_" + rawPassword; }
            public boolean matches(String rawPassword, String hashedPassword) {
                return hash(rawPassword).equals(hashedPassword);
            }
        }

        interface UserRepository {
            User findByEmail(String email);
            User save(User user);
        }

        static class InMemoryUserRepository implements UserRepository {
            private final Map<String, User> users = new HashMap<>();
            public User findByEmail(String email) { return users.get(email); }
            public User save(User user) { users.put(user.getEmail(), user); return user; }
        }

        static class AuthService {
            private final UserRepository userRepo;
            private final PasswordHashStrategy passwordHashStrategy;

            public AuthService(UserRepository userRepo, PasswordHashStrategy passwordHashStrategy) {
                this.userRepo = userRepo;
                this.passwordHashStrategy = passwordHashStrategy;
            }

            public User register(String name, String email, String password) {
                if (userRepo.findByEmail(email) != null) throw new IllegalArgumentException("Email already exists");
                User user = new User(name, email, passwordHashStrategy.hash(password), UserRole.CUSTOMER);
                userRepo.save(user);
                TokenFactory.createToken("EMAIL_VERIFICATION", user.getUserId());
                return user;
            }

            public TokenPair login(String email, String password) {
                User user = userRepo.findByEmail(email);
                if (user == null) throw new IllegalArgumentException("Invalid credentials");
                RefreshToken refreshToken = (RefreshToken) TokenFactory.createToken("REFRESH", user.getUserId());
                return new TokenPair("ACCESS_" + UUID.randomUUID(), refreshToken, 3600);
            }
        }

        // Structural Pattern: Facade.
        // The UI/API layer calls AuthFacade instead of directly calling repository, token factory, and service internals.
        static class AuthFacade {
            private final AuthService authService;
            public AuthFacade(AuthService authService) { this.authService = authService; }
            public User registerAccount(String name, String email, String password) {
                return authService.register(name, email, password);
            }
            public TokenPair loginAccount(String email, String password) {
                return authService.login(email, password);
            }
        }
    }

    // ============================================================
    // MODULE 2: PRODUCT CATALOG & DISCOVERY SERVICE
    // Patterns:
    // 1. Creational  - Builder: ProductBuilder creates Product objects step-by-step.
    // 2. Structural  - Proxy: ProductRepositoryProxy controls access to ProductRepository.
    // 3. Behavioral  - Strategy: RecommendationStrategy changes recommendation algorithm.
    // Related use cases: Browse Products, Search Products, View Details, Manage Product Listing, View Recommendations.
    // ============================================================
    static class Module2ProductCatalog {

        enum ProductStatus { ACTIVE, INACTIVE, OUT_OF_STOCK }

        static class Product {
            private final String productId;
            private final String productName;
            private final String description;
            private final BigDecimal price;
            private final int stockQuantity;
            private final String categoryId;
            private final String imageUrl;
            private ProductStatus status;

            private Product(ProductBuilder builder) {
                this.productId = UUID.randomUUID().toString();
                this.productName = builder.productName;
                this.description = builder.description;
                this.price = builder.price;
                this.stockQuantity = builder.stockQuantity;
                this.categoryId = builder.categoryId;
                this.imageUrl = builder.imageUrl;
                this.status = ProductStatus.ACTIVE;
            }

            public String getProductId() { return productId; }
            public String getProductName() { return productName; }
            public String getCategoryId() { return categoryId; }
            public ProductStatus getStatus() { return status; }
            public void markOutOfStock() { this.status = ProductStatus.OUT_OF_STOCK; }
        }

        // Creational Pattern: Builder.
        // Product has many fields, so Builder improves readability and avoids long constructors.
        static class ProductBuilder {
            private String productName;
            private String description;
            private BigDecimal price = BigDecimal.ZERO;
            private int stockQuantity;
            private String categoryId;
            private String imageUrl;

            public ProductBuilder setName(String productName) { this.productName = productName; return this; }
            public ProductBuilder setDescription(String description) { this.description = description; return this; }
            public ProductBuilder setPrice(BigDecimal price) { this.price = price; return this; }
            public ProductBuilder setStockQuantity(int stockQuantity) { this.stockQuantity = stockQuantity; return this; }
            public ProductBuilder setCategoryId(String categoryId) { this.categoryId = categoryId; return this; }
            public ProductBuilder setImageUrl(String imageUrl) { this.imageUrl = imageUrl; return this; }
            public Product build() { return new Product(this); }
        }

        interface ProductRepository {
            List<Product> findByCategory(String categoryId);
            Product findById(String productId);
            List<Product> search(String keyword);
            boolean save(Product product);
            boolean delete(String productId);
        }

        static class RealProductRepository implements ProductRepository {
            private final List<Product> products = new ArrayList<>();
            public List<Product> findByCategory(String categoryId) {
                List<Product> result = new ArrayList<>();
                for (Product p : products) if (p.getCategoryId().equals(categoryId)) result.add(p);
                return result;
            }
            public Product findById(String productId) {
                for (Product p : products) if (p.getProductId().equals(productId)) return p;
                return null;
            }
            public List<Product> search(String keyword) {
                List<Product> result = new ArrayList<>();
                for (Product p : products) if (p.getProductName().toLowerCase().contains(keyword.toLowerCase())) result.add(p);
                return result;
            }
            public boolean save(Product product) { products.add(product); return true; }
            public boolean delete(String productId) { return products.removeIf(p -> p.getProductId().equals(productId)); }
        }

        // Structural Pattern: Proxy.
        // The proxy can add validation, caching, or access control before reaching the real repository.
        static class ProductRepositoryProxy implements ProductRepository {
            private final ProductRepository realRepository;
            public ProductRepositoryProxy(ProductRepository realRepository) { this.realRepository = realRepository; }
            public List<Product> findByCategory(String categoryId) { return realRepository.findByCategory(categoryId); }
            public Product findById(String productId) { return realRepository.findById(productId); }
            public List<Product> search(String keyword) { return realRepository.search(keyword); }
            public boolean save(Product product) {
                if (product == null) throw new IllegalArgumentException("Product cannot be null");
                return realRepository.save(product);
            }
            public boolean delete(String productId) { return realRepository.delete(productId); }
        }

        // Behavioral Pattern: Strategy.
        // Recommendation logic can switch between trending, category-based, or default algorithms.
        interface RecommendationStrategy {
            List<Product> recommend(String customerId, List<Product> products);
        }

        static class DefaultRecommendationStrategy implements RecommendationStrategy {
            public List<Product> recommend(String customerId, List<Product> products) {
                return products.subList(0, Math.min(3, products.size()));
            }
        }

        static class ProductCatalogService {
            private final ProductRepository productRepository;
            private RecommendationStrategy recommendationStrategy;

            public ProductCatalogService(ProductRepository productRepository, RecommendationStrategy strategy) {
                this.productRepository = productRepository;
                this.recommendationStrategy = strategy;
            }

            public List<Product> browseByCategory(String categoryId) { return productRepository.findByCategory(categoryId); }
            public List<Product> searchProducts(String keyword) { return productRepository.search(keyword); }
            public Product viewProductDetails(String productId) { return productRepository.findById(productId); }
            public boolean createProduct(Product product) { return productRepository.save(product); }
            public List<Product> getRecommendedProducts(String customerId) {
                return recommendationStrategy.recommend(customerId, productRepository.search(""));
            }
        }
    }

    // ============================================================
    // MODULE 3: CART & ORDER MANAGEMENT
    // Patterns:
    // 1. Creational  - Factory Method: OrderFactory creates complete Order objects.
    // 2. Structural  - Composite: ShoppingCart and CartItem share CartComponent calculation.
    // 3. Behavioral  - State: OrderState controls order behavior by status.
    // Related use cases: Manage Cart, Apply Discount, Checkout, View Order History, Cancel Order.
    // ============================================================
    static class Module3CartOrder {

        // Structural Pattern: Composite.
        // CartItem is the leaf. ShoppingCart is the composite containing many CartItems.
        interface CartComponent { double calculateTotal(); }

        static class CartItem implements CartComponent {
            private final String cartItemId = UUID.randomUUID().toString();
            private final String productId;
            private final String productName;
            private int quantity;
            private final double unitPrice;

            public CartItem(String productId, String productName, int quantity, double unitPrice) {
                this.productId = productId;
                this.productName = productName;
                this.quantity = quantity;
                this.unitPrice = unitPrice;
            }

            public String getCartItemId() { return cartItemId; }
            public void updateQuantity(int quantity) {
                if (quantity <= 0) throw new IllegalArgumentException("Quantity must be greater than zero");
                this.quantity = quantity;
            }
            public double calculateTotal() { return quantity * unitPrice; }
        }

        static class Discount {
            private final String discountCode;
            private final String discountType;
            private final double discountValue;
            private final LocalDate expiryDate;
            private final String status;

            public Discount(String code, String type, double value, LocalDate expiryDate, String status) {
                this.discountCode = code;
                this.discountType = type;
                this.discountValue = value;
                this.expiryDate = expiryDate;
                this.status = status;
            }

            public boolean validateDiscount() {
                return "ACTIVE".equals(status) && !LocalDate.now().isAfter(expiryDate);
            }

            public double calculateDiscount(double cartTotal) {
                if (!validateDiscount()) return 0;
                if ("PERCENTAGE".equals(discountType)) return cartTotal * (discountValue / 100);
                if ("FIXED".equals(discountType)) return discountValue;
                return 0;
            }
        }

        static class ShoppingCart implements CartComponent {
            private final String cartId = UUID.randomUUID().toString();
            private final String customerId;
            private final List<CartItem> items = new ArrayList<>();
            private Discount discount;

            public ShoppingCart(String customerId) { this.customerId = customerId; }

            public void addItem(CartItem item) { items.add(item); }
            public void removeItem(String cartItemId) { items.removeIf(item -> item.getCartItemId().equals(cartItemId)); }
            public void applyDiscount(Discount discount) {
                if (!discount.validateDiscount()) throw new IllegalArgumentException("Invalid discount");
                this.discount = discount;
            }
            public double calculateSubtotal() {
                return items.stream().mapToDouble(CartItem::calculateTotal).sum();
            }
            public double calculateDiscountAmount() {
                return discount == null ? 0 : discount.calculateDiscount(calculateSubtotal());
            }
            public double calculateTotal() {
                return calculateSubtotal() - calculateDiscountAmount();
            }
            public boolean isEmpty() { return items.isEmpty(); }
            public List<CartItem> getItems() { return items; }
            public void clearCart() { items.clear(); discount = null; }
        }

        static class Customer {
            private final String customerId;
            private final String fullName;
            private final ShoppingCart shoppingCart;
            private final List<Order> orderHistory = new ArrayList<>();
            public Customer(String customerId, String fullName) {
                this.customerId = customerId;
                this.fullName = fullName;
                this.shoppingCart = new ShoppingCart(customerId);
            }
            public String getCustomerId() { return customerId; }
            public ShoppingCart getShoppingCart() { return shoppingCart; }
            public void addOrder(Order order) { orderHistory.add(order); }
            public List<Order> viewOrderHistory() { return orderHistory; }
        }

        static class Address {
            private final String recipientName;
            private final String fullAddress;
            public Address(String recipientName, String fullAddress) {
                this.recipientName = recipientName;
                this.fullAddress = fullAddress;
            }
            public boolean validateAddress() { return recipientName != null && fullAddress != null && !fullAddress.isBlank(); }
        }

        static class OrderItem {
            private final String orderItemId = UUID.randomUUID().toString();
            private final CartItem sourceCartItem;
            public OrderItem(CartItem sourceCartItem) { this.sourceCartItem = sourceCartItem; }
            public double calculateLineTotal() { return sourceCartItem.calculateTotal(); }
        }

        static class Invoice {
            private final String invoiceId = UUID.randomUUID().toString();
            private final String orderId;
            private final double totalAmount;
            public Invoice(String orderId, double totalAmount) {
                this.orderId = orderId;
                this.totalAmount = totalAmount;
            }
        }

        // Behavioral Pattern: State.
        // Each order status defines its own confirmation/cancellation behavior.
        interface OrderState {
            String getName();
            void confirm(Order order);
            void cancel(Order order, String reason);
        }

        static class PendingState implements OrderState {
            public String getName() { return "PENDING"; }
            public void confirm(Order order) { order.setState(new PaidState()); }
            public void cancel(Order order, String reason) {
                order.setCancellationReason(reason);
                order.setState(new CancelledState());
            }
        }

        static class PaidState implements OrderState {
            public String getName() { return "PAID"; }
            public void confirm(Order order) { order.setOrderStatus("PROCESSING"); }
            public void cancel(Order order, String reason) {
                order.setCancellationReason(reason);
                order.setState(new CancelledState());
            }
        }

        static class DeliveredState implements OrderState {
            public String getName() { return "DELIVERED"; }
            public void confirm(Order order) { throw new IllegalStateException("Delivered order cannot be confirmed again"); }
            public void cancel(Order order, String reason) { throw new IllegalStateException("Delivered order cannot be cancelled"); }
        }

        static class CancelledState implements OrderState {
            public String getName() { return "CANCELLED"; }
            public void confirm(Order order) { throw new IllegalStateException("Cancelled order cannot be confirmed"); }
            public void cancel(Order order, String reason) { throw new IllegalStateException("Order is already cancelled"); }
        }

        static class Order {
            private final String orderId = UUID.randomUUID().toString();
            private final String customerId;
            private final Address address;
            private final List<OrderItem> orderItems;
            private final double subtotal;
            private final double discountAmount;
            private final double shippingFee;
            private final double totalAmount;
            private final Invoice invoice;
            private String orderStatus = "PENDING";
            private String cancellationReason;
            private OrderState state = new PendingState();

            public Order(String customerId, Address address, List<OrderItem> orderItems,
                         double subtotal, double discountAmount, double shippingFee) {
                this.customerId = customerId;
                this.address = address;
                this.orderItems = orderItems;
                this.subtotal = subtotal;
                this.discountAmount = discountAmount;
                this.shippingFee = shippingFee;
                this.totalAmount = subtotal - discountAmount + shippingFee;
                this.invoice = new Invoice(orderId, totalAmount);
            }

            public String getOrderId() { return orderId; }
            public void setState(OrderState state) { this.state = state; this.orderStatus = state.getName(); }
            public void setOrderStatus(String orderStatus) { this.orderStatus = orderStatus; }
            public void setCancellationReason(String reason) { this.cancellationReason = reason; }
            public void confirmOrder() { state.confirm(this); }
            public void cancelOrder(String reason) { state.cancel(this, reason); }
        }

        // Creational Pattern: Factory Method.
        // Converts a ShoppingCart into a complete Order during checkout.
        static class OrderFactory {
            public static Order createOrder(Customer customer, ShoppingCart cart, Address address) {
                if (cart.isEmpty()) throw new IllegalArgumentException("Cannot checkout with an empty cart");
                if (!address.validateAddress()) throw new IllegalArgumentException("Invalid address");

                List<OrderItem> orderItems = new ArrayList<>();
                for (CartItem item : cart.getItems()) orderItems.add(new OrderItem(item));

                Order order = new Order(
                    customer.getCustomerId(),
                    address,
                    orderItems,
                    cart.calculateSubtotal(),
                    cart.calculateDiscountAmount(),
                    5.00
                );
                customer.addOrder(order);
                cart.clearCart();
                return order;
            }
        }
    }

    // ============================================================
    // MODULE 4: PAYMENT PROCESSING & NOTIFICATION SERVICE
    // Patterns:
    // 1. Creational  - Factory Method: PaymentHandlerFactory creates payment handlers.
    // 2. Structural  - Adapter: PaymentGatewayAdapter wraps external gateway format.
    // 3. Behavioral  - Observer: PaymentEventPublisher notifies notification/order services.
    // Related use cases: Process Payment, Detect Fraud, Retry Failure, Refund, Send Notification.
    // ============================================================
    static class Module4PaymentNotification {

        static class PaymentTransaction {
            private final String transactionId = UUID.randomUUID().toString();
            private final String orderId;
            private final double amount;
            private String status = "PENDING";
            public PaymentTransaction(String orderId, double amount) { this.orderId = orderId; this.amount = amount; }
            public String getOrderId() { return orderId; }
            public double getAmount() { return amount; }
            public String getStatus() { return status; }
            public void setStatus(String status) { this.status = status; }
        }

        // Creational Pattern: Factory Method.
        interface PaymentHandler { boolean process(PaymentTransaction transaction); }

        static class CardPaymentHandler implements PaymentHandler {
            public boolean process(PaymentTransaction transaction) { transaction.setStatus("PAID"); return true; }
        }

        static class EWalletPaymentHandler implements PaymentHandler {
            public boolean process(PaymentTransaction transaction) { transaction.setStatus("PAID"); return true; }
        }

        static class PaymentHandlerFactory {
            public static PaymentHandler createHandler(String paymentMethod) {
                if ("CARD".equalsIgnoreCase(paymentMethod)) return new CardPaymentHandler();
                if ("EWALLET".equalsIgnoreCase(paymentMethod)) return new EWalletPaymentHandler();
                throw new IllegalArgumentException("Unsupported payment method");
            }
        }

        // Structural Pattern: Adapter.
        // Converts our PaymentTransaction into the external gateway request format.
        static class ExternalPaymentGateway {
            public boolean charge(String referenceNo, double amount) { return amount > 0; }
            public boolean refund(String referenceNo, double amount) { return amount > 0; }
        }

        static class PaymentGatewayAdapter {
            private final ExternalPaymentGateway gateway;
            public PaymentGatewayAdapter(ExternalPaymentGateway gateway) { this.gateway = gateway; }
            public boolean processPayment(PaymentTransaction transaction) {
                return gateway.charge(transaction.getOrderId(), transaction.getAmount());
            }
            public boolean processRefund(PaymentTransaction transaction) {
                return gateway.refund(transaction.getOrderId(), transaction.getAmount());
            }
        }

        // Behavioral Pattern: Observer.
        interface PaymentObserver { void update(PaymentTransaction transaction); }

        static class NotificationService implements PaymentObserver {
            public void update(PaymentTransaction transaction) {
                System.out.println("Notification sent for order " + transaction.getOrderId() + ": " + transaction.getStatus());
            }
        }

        static class OrderService implements PaymentObserver {
            public void update(PaymentTransaction transaction) {
                System.out.println("Order service updated order " + transaction.getOrderId());
            }
        }

        static class PaymentEventPublisher {
            private final List<PaymentObserver> observers = new ArrayList<>();
            public void subscribe(PaymentObserver observer) { observers.add(observer); }
            public void notifyObservers(PaymentTransaction transaction) {
                for (PaymentObserver observer : observers) observer.update(transaction);
            }
        }

        static class PaymentService {
            private final PaymentEventPublisher publisher = new PaymentEventPublisher();
            private final PaymentGatewayAdapter gatewayAdapter = new PaymentGatewayAdapter(new ExternalPaymentGateway());
            public PaymentService() {
                publisher.subscribe(new NotificationService());
                publisher.subscribe(new OrderService());
            }
            public PaymentTransaction processPayment(String orderId, double amount, String method) {
                PaymentTransaction transaction = new PaymentTransaction(orderId, amount);
                PaymentHandler handler = PaymentHandlerFactory.createHandler(method);
                if (handler.process(transaction) && gatewayAdapter.processPayment(transaction)) transaction.setStatus("PAYMENT_SUCCEEDED");
                else transaction.setStatus("PAYMENT_FAILED");
                publisher.notifyObservers(transaction);
                return transaction;
            }
        }
    }

    // ============================================================
    // MODULE 5: SHIPMENT TRACKING & FULFILMENT SERVICE
    // Patterns:
    // 1. Creational  - Factory Method: CarrierFactory creates carrier objects.
    // 2. Structural  - Adapter: WebhookAdapter standardizes carrier webhook payloads.
    // 3. Behavioral  - Observer: ShipmentSubject notifies customer/admin when status changes.
    // Related use cases: Create Shipment, Update Status Webhook, Track Delivery, Failed Delivery, Return.
    // ============================================================
    static class Module5Shipment {

        enum ShipmentStatus { PENDING, OUT_FOR_DELIVERY, DELIVERED, DELIVERY_FAILED, RETURN_TO_SENDER, LOST_IN_TRANSIT }
        enum ShipmentType { OUTBOUND, RETURN }

        static class Shipment {
            private final UUID shipmentId = UUID.randomUUID();
            private final UUID orderId;
            private final UUID customerId;
            private String trackingNumber;
            private String carrierName;
            private ShipmentStatus status = ShipmentStatus.PENDING;
            private final ShipmentType type;
            private final List<TrackingEvent> events = new ArrayList<>();

            public Shipment(UUID orderId, UUID customerId, ShipmentType type) {
                this.orderId = orderId;
                this.customerId = customerId;
                this.type = type;
            }

            public void assignCarrier(String carrierName, String trackingNumber) {
                this.carrierName = carrierName;
                this.trackingNumber = trackingNumber;
            }
            public void updateStatus(ShipmentStatus status) { this.status = status; }
            public void addTrackingEvent(TrackingEvent event) { events.add(event); }
            public String getTrackingNumber() { return trackingNumber; }
            public ShipmentStatus getStatus() { return status; }
        }

        static class TrackingEvent {
            private final UUID eventId = UUID.randomUUID();
            private final ShipmentStatus status;
            private final String location;
            private final LocalDateTime timestamp = LocalDateTime.now();
            public TrackingEvent(ShipmentStatus status, String location) {
                this.status = status;
                this.location = location;
            }
        }

        // Creational Pattern: Factory Method.
        interface Carrier { String getName(); String generateLabel(); }

        static class DHLCarrier implements Carrier {
            public String getName() { return "DHL"; }
            public String generateLabel() { return "DHL-" + UUID.randomUUID(); }
        }

        static class PosLajuCarrier implements Carrier {
            public String getName() { return "PosLaju"; }
            public String generateLabel() { return "POS-" + UUID.randomUUID(); }
        }

        static class CarrierFactory {
            public static Carrier createCarrier(String carrierType) {
                if ("DHL".equalsIgnoreCase(carrierType)) return new DHLCarrier();
                if ("POSLAJU".equalsIgnoreCase(carrierType)) return new PosLajuCarrier();
                throw new IllegalArgumentException("Unsupported carrier");
            }
        }

        // Structural Pattern: Adapter.
        // Converts different carrier webhook data into a standard TrackingEvent.
        static class WebhookAdapter {
            public TrackingEvent adapt(String carrierName, Map<String, String> webhookData) {
                String statusText = webhookData.getOrDefault("status", "PENDING");
                String location = webhookData.getOrDefault("location", "Unknown");
                ShipmentStatus status = ShipmentStatus.valueOf(statusText);
                return new TrackingEvent(status, location);
            }
        }

        // Behavioral Pattern: Observer.
        interface ShipmentObserver { void update(Shipment shipment); }

        static class CustomerNotificationObserver implements ShipmentObserver {
            public void update(Shipment shipment) {
                System.out.println("Customer notified: shipment status is " + shipment.getStatus());
            }
        }

        static class AdminDashboardObserver implements ShipmentObserver {
            public void update(Shipment shipment) {
                System.out.println("Admin dashboard updated for tracking " + shipment.getTrackingNumber());
            }
        }

        static class ShipmentSubject {
            private final List<ShipmentObserver> observers = new ArrayList<>();
            public void subscribe(ShipmentObserver observer) { observers.add(observer); }
            public void notifyObservers(Shipment shipment) {
                for (ShipmentObserver observer : observers) observer.update(shipment);
            }
        }

        static class ShipmentService {
            private final List<Shipment> shipments = new ArrayList<>();
            private final WebhookAdapter webhookAdapter = new WebhookAdapter();
            private final ShipmentSubject subject = new ShipmentSubject();

            public ShipmentService() {
                subject.subscribe(new CustomerNotificationObserver());
                subject.subscribe(new AdminDashboardObserver());
            }

            public Shipment createShipment(UUID orderId, UUID customerId, String carrierType) {
                Shipment shipment = new Shipment(orderId, customerId, ShipmentType.OUTBOUND);
                Carrier carrier = CarrierFactory.createCarrier(carrierType);
                shipment.assignCarrier(carrier.getName(), carrier.generateLabel());
                shipments.add(shipment);
                subject.notifyObservers(shipment);
                return shipment;
            }

            public void processWebhook(String carrierName, String trackingNumber, Map<String, String> webhookData) {
                Shipment shipment = findByTrackingNumber(trackingNumber);
                TrackingEvent event = webhookAdapter.adapt(carrierName, webhookData);
                shipment.addTrackingEvent(event);
                shipment.updateStatus(ShipmentStatus.valueOf(webhookData.get("status")));
                subject.notifyObservers(shipment);
            }

            private Shipment findByTrackingNumber(String trackingNumber) {
                for (Shipment shipment : shipments) {
                    if (shipment.getTrackingNumber().equals(trackingNumber)) return shipment;
                }
                throw new IllegalArgumentException("Shipment not found");
            }
        }
    }

    /**
     * Optional demo main method.
     * The report does not need to include this method, but it proves the combined sample is executable.
     */
    public static void main(String[] args) {
        Module3CartOrder.Customer customer = new Module3CartOrder.Customer("CUS-001", "Ali Tan");
        customer.getShoppingCart().addItem(new Module3CartOrder.CartItem("P001", "Keyboard", 2, 89.90));
        customer.getShoppingCart().applyDiscount(new Module3CartOrder.Discount("SAVE10", "PERCENTAGE", 10, LocalDate.now().plusDays(30), "ACTIVE"));
        Module3CartOrder.Address address = new Module3CartOrder.Address("Ali Tan", "Johor Bahru, Malaysia");
        Module3CartOrder.Order order = Module3CartOrder.OrderFactory.createOrder(customer, customer.getShoppingCart(), address);
        order.confirmOrder();
        System.out.println("Sample checkout completed. Order ID: " + order.getOrderId());
    }
}
