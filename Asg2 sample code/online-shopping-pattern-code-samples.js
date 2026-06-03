/**
 * Online Shopping System - Assignment 2 Pattern Code Samples
 * Language: JavaScript (ES6+)
 * Purpose: Code samples translated from the UML class diagrams for the five modules.
 * Note: This file is UI-ready sample logic. Vue components can import these services later.
 */

// ============================================================
// Shared Utility
// ============================================================

class IdGenerator {
  static next(prefix) {
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  }
}

class AppError extends Error {
  constructor(message, code = 'APP_ERROR') {
    super(message);
    this.code = code;
  }
}

// ============================================================
// MODULE 1: User Authentication & Identity Service
// UML basis: User, AbstractToken, RefreshToken, PasswordResetToken,
// EmailVerificationToken, TokenPair, AuthService, UserRepository,
// TokenStore, EmailService, LoginAttemptLog, UserStatus, UserRole.
// Patterns:
// 1. Creational  - Factory Method: TokenFactory
// 2. Structural  - Facade: AuthFacade
// 3. Behavioral  - Strategy: PasswordPolicyStrategy
// ============================================================

const UserStatus = Object.freeze({
  PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
  DEACTIVATED: 'DEACTIVATED'
});

const UserRole = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  ADMIN: 'ADMIN',
  SUPPORT: 'SUPPORT'
});

class User {
  constructor({ name, email, passwordHash, role = UserRole.CUSTOMER }) {
    this.userId = IdGenerator.next('USER');
    this.name = name;
    this.email = email;
    this.passwordHash = passwordHash;
    this.status = UserStatus.PENDING_VERIFICATION;
    this.role = role;
    this.loginAttemptLog = new LoginAttemptLog(this.userId);
  }

  activate() {
    this.status = UserStatus.ACTIVE;
  }

  lock() {
    this.status = UserStatus.LOCKED;
  }

  changePassword(newPasswordHash) {
    this.passwordHash = newPasswordHash;
  }
}

class LoginAttemptLog {
  constructor(userId) {
    this.userId = userId;
    this.attemptCount = 0;
    this.lastAttempt = null;
    this.ipAddress = null;
  }

  increment(ipAddress = '127.0.0.1') {
    this.attemptCount += 1;
    this.lastAttempt = new Date();
    this.ipAddress = ipAddress;
  }

  reset() {
    this.attemptCount = 0;
  }

  isLocked() {
    return this.attemptCount >= 5;
  }
}

class AbstractToken {
  constructor(userId, ttlMinutes = 60) {
    this.tokenId = IdGenerator.next('TOKEN');
    this.userId = userId;
    this.tokenHash = Math.random().toString(36).substring(2);
    this.expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
  }

  isExpired() {
    return new Date() > this.expiresAt;
  }
}

class RefreshToken extends AbstractToken {
  constructor(userId) {
    super(userId, 60 * 24 * 7);
    this.revoked = false;
  }

  revoke() {
    this.revoked = true;
  }
}

class PasswordResetToken extends AbstractToken {
  constructor(userId) {
    super(userId, 15);
    this.used = false;
  }

  validate() {
    return !this.used && !this.isExpired();
  }
}

class EmailVerificationToken extends AbstractToken {
  constructor(userId) {
    super(userId, 60 * 24);
  }

  verify() {
    return !this.isExpired();
  }
}

class TokenPair {
  constructor(accessToken, refreshToken) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.expiresIn = 3600;
  }
}

// Creational Pattern: Factory Method
class TokenFactory {
  static createToken(type, userId) {
    switch (type) {
      case 'REFRESH':
        return new RefreshToken(userId);
      case 'PASSWORD_RESET':
        return new PasswordResetToken(userId);
      case 'EMAIL_VERIFICATION':
        return new EmailVerificationToken(userId);
      default:
        throw new AppError('Unsupported token type', 'TOKEN_TYPE_ERROR');
    }
  }
}

// Behavioral Pattern: Strategy
class PasswordPolicyStrategy {
  validate(password) {
    throw new Error('validate() must be implemented');
  }
}

class StandardPasswordPolicy extends PasswordPolicyStrategy {
  validate(password) {
    return password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password);
  }
}

class StrongPasswordPolicy extends PasswordPolicyStrategy {
  validate(password) {
    return (
      password.length >= 12 &&
      /[A-Z]/.test(password) &&
      /[0-9]/.test(password) &&
      /[^A-Za-z0-9]/.test(password)
    );
  }
}

class UserRepository {
  constructor() {
    this.users = [];
  }

  findByEmail(email) {
    return this.users.find(user => user.email === email) || null;
  }

  findById(userId) {
    return this.users.find(user => user.userId === userId) || null;
  }

  save(user) {
    const existingIndex = this.users.findIndex(item => item.userId === user.userId);
    if (existingIndex >= 0) this.users[existingIndex] = user;
    else this.users.push(user);
    return user;
  }
}

class TokenStore {
  constructor() {
    this.tokens = new Map();
  }

  store(tokenHash, token) {
    this.tokens.set(tokenHash, token);
  }

  find(tokenHash) {
    return this.tokens.get(tokenHash) || null;
  }

  revoke(tokenHash) {
    const token = this.find(tokenHash);
    if (token && typeof token.revoke === 'function') token.revoke();
  }
}

class EmailService {
  sendVerification(user, token) {
    console.log(`[Email] Verification email sent to ${user.email}: ${token.tokenHash}`);
  }

  sendPasswordReset(user, token) {
    console.log(`[Email] Password reset email sent to ${user.email}: ${token.tokenHash}`);
  }

  sendLoginAlert(user) {
    console.log(`[Email] Login alert sent to ${user.email}`);
  }
}

class AuthService {
  constructor(userRepository, tokenStore, emailService, passwordPolicy) {
    this.userRepo = userRepository;
    this.tokenStore = tokenStore;
    this.emailService = emailService;
    this.passwordPolicy = passwordPolicy;
  }

  hashPassword(password) {
    return `hashed_${password}`;
  }

  register(dto) {
    if (this.userRepo.findByEmail(dto.email)) {
      throw new AppError('Email already registered', 'DUPLICATE_EMAIL');
    }
    if (!this.passwordPolicy.validate(dto.password)) {
      throw new AppError('Password does not meet policy', 'WEAK_PASSWORD');
    }

    const user = new User({
      name: dto.name,
      email: dto.email,
      passwordHash: this.hashPassword(dto.password),
      role: dto.role || UserRole.CUSTOMER
    });

    this.userRepo.save(user);
    const token = TokenFactory.createToken('EMAIL_VERIFICATION', user.userId);
    this.tokenStore.store(token.tokenHash, token);
    this.emailService.sendVerification(user, token);
    return user;
  }

  verifyEmail(tokenHash) {
    const token = this.tokenStore.find(tokenHash);
    if (!token || !token.verify()) throw new AppError('Invalid verification token', 'INVALID_TOKEN');
    const user = this.userRepo.findById(token.userId);
    user.activate();
    this.userRepo.save(user);
    return user;
  }

  login(dto) {
    const user = this.userRepo.findByEmail(dto.email);
    if (!user) throw new AppError('Invalid credentials', 'INVALID_LOGIN');
    if (user.status !== UserStatus.ACTIVE) throw new AppError('User account is not active', 'ACCOUNT_BLOCKED');

    const expectedHash = this.hashPassword(dto.password);
    if (user.passwordHash !== expectedHash) {
      user.loginAttemptLog.increment(dto.ipAddress);
      if (user.loginAttemptLog.isLocked()) user.lock();
      throw new AppError('Invalid credentials', 'INVALID_LOGIN');
    }

    user.loginAttemptLog.reset();
    const refreshToken = TokenFactory.createToken('REFRESH', user.userId);
    this.tokenStore.store(refreshToken.tokenHash, refreshToken);
    const accessToken = `access_${Math.random().toString(36).substring(2)}`;
    this.emailService.sendLoginAlert(user);
    return new TokenPair(accessToken, refreshToken.tokenHash);
  }

  logout(refreshTokenHash) {
    this.tokenStore.revoke(refreshTokenHash);
  }

  refreshToken(refreshTokenHash) {
    const token = this.tokenStore.find(refreshTokenHash);
    if (!token || token.revoked || token.isExpired()) {
      throw new AppError('Refresh token invalid', 'INVALID_REFRESH_TOKEN');
    }
    token.revoke();
    const newRefreshToken = TokenFactory.createToken('REFRESH', token.userId);
    this.tokenStore.store(newRefreshToken.tokenHash, newRefreshToken);
    return new TokenPair(`access_${Date.now()}`, newRefreshToken.tokenHash);
  }

  resetPassword(dto) {
    const user = this.userRepo.findByEmail(dto.email);
    if (!user) return true;
    const resetToken = TokenFactory.createToken('PASSWORD_RESET', user.userId);
    this.tokenStore.store(resetToken.tokenHash, resetToken);
    this.emailService.sendPasswordReset(user, resetToken);
    return true;
  }
}

// Structural Pattern: Facade
class AuthFacade {
  constructor() {
    this.userRepo = new UserRepository();
    this.tokenStore = new TokenStore();
    this.emailService = new EmailService();
    this.authService = new AuthService(
      this.userRepo,
      this.tokenStore,
      this.emailService,
      new StandardPasswordPolicy()
    );
  }

  register(dto) { return this.authService.register(dto); }
  verifyEmail(tokenHash) { return this.authService.verifyEmail(tokenHash); }
  login(dto) { return this.authService.login(dto); }
  logout(refreshTokenHash) { return this.authService.logout(refreshTokenHash); }
  refreshToken(refreshTokenHash) { return this.authService.refreshToken(refreshTokenHash); }
  resetPassword(dto) { return this.authService.resetPassword(dto); }
}

// ============================================================
// MODULE 2: Product Catalog & Discovery Service
// UML basis: Customer, Admin, Category, Product, ProductImage,
// Review, ProductCatalogService, ProductRepository,
// RecommendationEngine, ProductStatus.
// Patterns:
// 1. Creational  - Builder: ProductBuilder
// 2. Structural  - Proxy: CachedProductRepositoryProxy
// 3. Behavioral  - Strategy: RecommendationStrategy
// ============================================================

const ProductStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  OUT_OF_STOCK: 'OUT_OF_STOCK'
});

class Product {
  constructor({ productId, productName, description, price, stockQuantity, categoryId, imageUrl, status }) {
    this.productId = productId || IdGenerator.next('PROD');
    this.productName = productName;
    this.description = description;
    this.price = price;
    this.stockQuantity = stockQuantity;
    this.categoryId = categoryId;
    this.imageUrl = imageUrl;
    this.status = status || ProductStatus.ACTIVE;
    this.images = [];
    this.reviews = [];
  }

  isAvailable() {
    return this.status === ProductStatus.ACTIVE && this.stockQuantity > 0;
  }

  updateDetails(data) {
    Object.assign(this, data);
  }

  markOutOfStock() {
    this.status = ProductStatus.OUT_OF_STOCK;
  }
}

// Creational Pattern: Builder
class ProductBuilder {
  constructor() {
    this.product = {};
  }

  setName(name) { this.product.productName = name; return this; }
  setDescription(description) { this.product.description = description; return this; }
  setPrice(price) { this.product.price = price; return this; }
  setStock(stockQuantity) { this.product.stockQuantity = stockQuantity; return this; }
  setCategory(categoryId) { this.product.categoryId = categoryId; return this; }
  setImage(imageUrl) { this.product.imageUrl = imageUrl; return this; }

  build() {
    if (!this.product.productName || this.product.price == null) {
      throw new AppError('Product name and price are required', 'INVALID_PRODUCT');
    }
    return new Product(this.product);
  }
}

class Category {
  constructor(categoryName) {
    this.categoryId = IdGenerator.next('CAT');
    this.categoryName = categoryName;
  }

  getRelatedCategories(categories) {
    return categories.filter(item => item.categoryId !== this.categoryId);
  }
}

class ProductImage {
  constructor(imageUrl, fileName, fileType, fileSize) {
    this.imageId = IdGenerator.next('IMG');
    this.imageUrl = imageUrl;
    this.fileName = fileName;
    this.fileType = fileType;
    this.fileSize = fileSize;
  }

  isValid() {
    return ['jpg', 'jpeg', 'png', 'webp'].includes(this.fileType.toLowerCase()) && this.fileSize <= 5_000_000;
  }
}

class Review {
  constructor(productId, customerId, rating, comment) {
    this.reviewId = IdGenerator.next('REV');
    this.productId = productId;
    this.customerId = customerId;
    this.rating = rating;
    this.comment = comment;
  }

  isValidRating() {
    return this.rating >= 1 && this.rating <= 5;
  }
}

class ProductRepository {
  constructor() {
    this.products = [];
  }

  findByCategory(categoryId) {
    return this.products.filter(product => product.categoryId === categoryId);
  }

  findById(productId) {
    return this.products.find(product => product.productId === productId) || null;
  }

  search(keyword) {
    const q = keyword.toLowerCase();
    return this.products.filter(product =>
      product.productName.toLowerCase().includes(q) ||
      product.description.toLowerCase().includes(q)
    );
  }

  save(product) {
    const index = this.products.findIndex(item => item.productId === product.productId);
    if (index >= 0) this.products[index] = product;
    else this.products.push(product);
    return product;
  }

  update(product) {
    return this.save(product);
  }

  delete(productId) {
    const before = this.products.length;
    this.products = this.products.filter(product => product.productId !== productId);
    return this.products.length < before;
  }
}

// Structural Pattern: Proxy
class CachedProductRepositoryProxy {
  constructor(productRepository) {
    this.productRepository = productRepository;
    this.cacheLayer = new Map();
  }

  findByCategory(categoryId) {
    const cacheKey = `category:${categoryId}`;
    if (!this.cacheLayer.has(cacheKey)) {
      this.cacheLayer.set(cacheKey, this.productRepository.findByCategory(categoryId));
    }
    return this.cacheLayer.get(cacheKey);
  }

  search(keyword) {
    const cacheKey = `search:${keyword}`;
    if (!this.cacheLayer.has(cacheKey)) {
      this.cacheLayer.set(cacheKey, this.productRepository.search(keyword));
    }
    return this.cacheLayer.get(cacheKey);
  }

  save(product) {
    this.cacheLayer.clear();
    return this.productRepository.save(product);
  }

  update(product) {
    this.cacheLayer.clear();
    return this.productRepository.update(product);
  }

  delete(productId) {
    this.cacheLayer.clear();
    return this.productRepository.delete(productId);
  }
}

// Behavioral Pattern: Strategy
class RecommendationStrategy {
  recommend(customerId, products) {
    throw new Error('recommend() must be implemented');
  }
}

class TrendingRecommendationStrategy extends RecommendationStrategy {
  recommend(customerId, products) {
    return products.filter(product => product.isAvailable()).slice(0, 3);
  }
}

class CategoryBasedRecommendationStrategy extends RecommendationStrategy {
  constructor(preferredCategoryId) {
    super();
    this.preferredCategoryId = preferredCategoryId;
  }

  recommend(customerId, products) {
    return products.filter(product => product.categoryId === this.preferredCategoryId && product.isAvailable());
  }
}

class RecommendationEngine {
  constructor(strategy = new TrendingRecommendationStrategy()) {
    this.strategy = strategy;
  }

  setStrategy(strategy) {
    this.strategy = strategy;
  }

  recommend(customerId, products) {
    return this.strategy.recommend(customerId, products);
  }
}

class ProductCatalogService {
  constructor(productRepository, recommendationEngine) {
    this.productRepository = productRepository;
    this.recommendationEngine = recommendationEngine;
  }

  getProductsByCategory(categoryId) {
    return this.productRepository.findByCategory(categoryId);
  }

  searchProducts(keyword) {
    return this.productRepository.search(keyword);
  }

  viewProductDetails(productId) {
    const product = this.productRepository.productRepository
      ? this.productRepository.productRepository.findById(productId)
      : this.productRepository.findById(productId);
    if (!product) throw new AppError('Product not found', 'PRODUCT_NOT_FOUND');
    return product;
  }

  getRecommendedProducts(customerId) {
    const repository = this.productRepository.productRepository || this.productRepository;
    return this.recommendationEngine.recommend(customerId, repository.products);
  }

  createProduct(product) {
    this.validateProduct(product);
    return this.productRepository.save(product);
  }

  updateProduct(product) {
    this.validateProduct(product);
    return this.productRepository.update(product);
  }

  deleteProduct(productId) {
    return this.productRepository.delete(productId);
  }

  validateProduct(product) {
    if (!product.productName || product.price < 0 || product.stockQuantity < 0) {
      throw new AppError('Invalid product details', 'INVALID_PRODUCT');
    }
    return true;
  }
}

// ============================================================
// MODULE 3: Cart & Order Management
// UML basis: Customer, ShoppingCart, CartItem, Discount, Address,
// Order, OrderItem, Invoice.
// Patterns:
// 1. Creational  - Factory Method: OrderFactory
// 2. Structural  - Composite: ShoppingCart contains CartItems
// 3. Behavioral  - State: OrderState
// ============================================================

class CartItem {
  constructor(productId, productName, quantity, unitPrice) {
    this.cartItemId = IdGenerator.next('CARTITEM');
    this.productId = productId;
    this.productName = productName;
    this.quantity = quantity;
    this.unitPrice = unitPrice;
    this.lineTotal = this.calculateLineTotal();
  }

  updateQuantity(quantity) {
    this.quantity = quantity;
    this.lineTotal = this.calculateLineTotal();
  }

  calculateLineTotal() {
    return this.quantity * this.unitPrice;
  }
}

// Structural Pattern: Composite
class ShoppingCart {
  constructor(customerId) {
    this.cartId = IdGenerator.next('CART');
    this.customerId = customerId;
    this.items = [];
    this.subtotal = 0;
    this.discountAmount = 0;
    this.totalAmount = 0;
  }

  addItem(productId, productName, quantity, unitPrice) {
    const existing = this.items.find(item => item.productId === productId);
    if (existing) existing.updateQuantity(existing.quantity + quantity);
    else this.items.push(new CartItem(productId, productName, quantity, unitPrice));
    this.calculateTotal();
  }

  removeItem(cartItemId) {
    this.items = this.items.filter(item => item.cartItemId !== cartItemId);
    this.calculateTotal();
  }

  updateItem(cartItemId, quantity) {
    const item = this.items.find(item => item.cartItemId === cartItemId);
    if (!item) throw new AppError('Cart item not found', 'CART_ITEM_NOT_FOUND');
    item.updateQuantity(quantity);
    this.calculateTotal();
  }

  clearCart() {
    this.items = [];
    this.calculateTotal();
  }

  calculateSubtotal() {
    this.subtotal = this.items.reduce((sum, item) => sum + item.calculateLineTotal(), 0);
    return this.subtotal;
  }

  calculateTotal() {
    this.calculateSubtotal();
    this.totalAmount = Math.max(0, this.subtotal - this.discountAmount);
    return this.totalAmount;
  }

  isEmpty() {
    return this.items.length === 0;
  }
}

class Discount {
  constructor(discountCode, discountType, discountValue, expiryDate) {
    this.discountCode = discountCode;
    this.discountType = discountType;
    this.discountValue = discountValue;
    this.expiryDate = expiryDate;
    this.status = 'ACTIVE';
  }

  validateDiscountCode() {
    return this.status === 'ACTIVE' && new Date() <= this.expiryDate;
  }

  calculateDiscount(cartTotal) {
    if (!this.validateDiscountCode()) return 0;
    if (this.discountType === 'PERCENTAGE') return cartTotal * (this.discountValue / 100);
    return this.discountValue;
  }

  applyDiscount(cart) {
    cart.discountAmount = this.calculateDiscount(cart.subtotal);
    cart.calculateTotal();
  }
}

class Address {
  constructor({ recipientName, phoneNumber, street, city, state, postalCode, country }) {
    this.customerId = null;
    this.recipientName = recipientName;
    this.phoneNumber = phoneNumber;
    this.street = street;
    this.city = city;
    this.state = state;
    this.postalCode = postalCode;
    this.country = country;
  }

  validateAddress() {
    return Boolean(this.recipientName && this.phoneNumber && this.street && this.city && this.postalCode);
  }

  getFullAddress() {
    return `${this.street}, ${this.city}, ${this.state}, ${this.postalCode}, ${this.country}`;
  }
}

class OrderItem {
  constructor(cartItem) {
    this.orderItemId = IdGenerator.next('ORDERITEM');
    this.productId = cartItem.productId;
    this.productName = cartItem.productName;
    this.quantity = cartItem.quantity;
    this.unitPrice = cartItem.unitPrice;
    this.lineTotal = this.calculateLineTotal();
  }

  calculateLineTotal() {
    return this.quantity * this.unitPrice;
  }
}

// Behavioral Pattern: State
class OrderState {
  confirm(order) { throw new Error('confirm() not allowed'); }
  cancel(order, reason) { throw new Error('cancel() not allowed'); }
  name() { return 'UNKNOWN'; }
}

class PendingOrderState extends OrderState {
  confirm(order) {
    order.orderStatus = 'CONFIRMED';
    order.state = new ConfirmedOrderState();
  }

  cancel(order, reason) {
    order.orderStatus = 'CANCELLED';
    order.cancellationReason = reason;
    order.state = new CancelledOrderState();
  }

  name() { return 'PENDING'; }
}

class ConfirmedOrderState extends OrderState {
  cancel(order, reason) {
    order.orderStatus = 'CANCELLED';
    order.cancellationReason = reason;
    order.state = new CancelledOrderState();
  }

  name() { return 'CONFIRMED'; }
}

class CancelledOrderState extends OrderState {
  name() { return 'CANCELLED'; }
}

class Order {
  constructor({ customerId, shippingAddress, paymentMethod, cart }) {
    this.orderId = IdGenerator.next('ORDER');
    this.customerId = customerId;
    this.orderDate = new Date();
    this.orderStatus = 'PENDING';
    this.paymentStatus = 'UNPAID';
    this.shippingMethod = null;
    this.shippingFee = 8.0;
    this.discountAmount = cart.discountAmount;
    this.subtotal = cart.subtotal;
    this.totalAmount = cart.totalAmount + this.shippingFee;
    this.cancellationReason = null;
    this.shippingAddress = shippingAddress;
    this.items = cart.items.map(item => new OrderItem(item));
    this.state = new PendingOrderState();
  }

  confirmOrder() {
    this.state.confirm(this);
  }

  cancelOrder(reason) {
    this.state.cancel(this, reason);
  }

  updateOrderStatus(status) {
    this.orderStatus = status;
  }

  calculateOrderTotal() {
    this.totalAmount = this.items.reduce((sum, item) => sum + item.calculateLineTotal(), 0) + this.shippingFee - this.discountAmount;
    return this.totalAmount;
  }
}

// Creational Pattern: Factory Method
class OrderFactory {
  static createOrder(customerId, cart, address, paymentMethod = 'CARD') {
    if (cart.isEmpty()) throw new AppError('Cart is empty', 'EMPTY_CART');
    if (!address.validateAddress()) throw new AppError('Invalid address', 'INVALID_ADDRESS');
    return new Order({ customerId, shippingAddress: address, paymentMethod, cart });
  }
}

class Invoice {
  constructor(order) {
    this.invoiceId = IdGenerator.next('INV');
    this.orderId = order.orderId;
    this.invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(Math.random() * 9999)}`;
    this.issuedDate = new Date();
    this.totalAmount = order.totalAmount;
    this.invoiceStatus = 'ISSUED';
  }

  generateInvoice() { return this; }
  downloadInvoice() { console.log(`Downloading invoice ${this.invoiceNumber}`); }
  getInvoiceDetails() { return this; }
}

class CartOrderService {
  constructor() {
    this.carts = new Map();
    this.orders = [];
  }

  getOrCreateCart(customerId) {
    if (!this.carts.has(customerId)) this.carts.set(customerId, new ShoppingCart(customerId));
    return this.carts.get(customerId);
  }

  applyDiscount(customerId, discount) {
    const cart = this.getOrCreateCart(customerId);
    discount.applyDiscount(cart);
    return cart;
  }

  checkout(customerId, address, paymentMethod) {
    const cart = this.getOrCreateCart(customerId);
    const order = OrderFactory.createOrder(customerId, cart, address, paymentMethod);
    order.confirmOrder();
    this.orders.push(order);
    cart.clearCart();
    return order;
  }

  viewOrderHistory(customerId) {
    return this.orders.filter(order => order.customerId === customerId);
  }

  cancelOrder(orderId, reason) {
    const order = this.orders.find(order => order.orderId === orderId);
    if (!order) throw new AppError('Order not found', 'ORDER_NOT_FOUND');
    order.cancelOrder(reason);
    return order;
  }
}

// ============================================================
// MODULE 4: Payment Processing & Notification Service
// UML basis: PaymentGateway, PaymentService, RiskEngineService,
// MessageBroker, NotificationService, ExternalMailSMSGateway,
// Customer, Admin, WebMobileApp, OrderService.
// Patterns:
// 1. Creational  - Factory Method: PaymentGatewayFactory
// 2. Structural  - Adapter: ExternalGatewayAdapter
// 3. Behavioral  - Observer: MessageBroker event subscribers
// ============================================================

class PaymentGateway {
  constructor(providerName) {
    this.gatewayId = IdGenerator.next('GATEWAY');
    this.providerName = providerName;
  }

  processPayment(paymentRequest) { throw new Error('processPayment() must be implemented'); }
  processRefund(refundRequest) { throw new Error('processRefund() must be implemented'); }
  queryTransactionStatus(reference) { return { reference, status: 'UNKNOWN' }; }
  retryPayment(idempotencyKey) { return { idempotencyKey, status: 'RETRIED' }; }
}

class StripeGateway extends PaymentGateway {
  constructor() { super('Stripe'); }

  processPayment(paymentRequest) {
    return { reference: IdGenerator.next('PAY'), status: 'SUCCEEDED', amount: paymentRequest.amount };
  }

  processRefund(refundRequest) {
    return { reference: IdGenerator.next('REFUND'), status: 'REFUNDED', amount: refundRequest.amount };
  }
}

class ToyyibPayGateway extends PaymentGateway {
  constructor() { super('ToyyibPay'); }

  processPayment(paymentRequest) {
    return { billCode: IdGenerator.next('BILL'), paymentStatus: 'SUCCESS', paidAmount: paymentRequest.amount };
  }

  processRefund(refundRequest) {
    return { refundCode: IdGenerator.next('TPREF'), refundStatus: 'SUCCESS', paidAmount: refundRequest.amount };
  }
}

// Creational Pattern: Factory Method
class PaymentGatewayFactory {
  static createGateway(providerName) {
    if (providerName === 'STRIPE') return new StripeGateway();
    if (providerName === 'TOYYIBPAY') return new ToyyibPayGateway();
    throw new AppError('Unsupported payment gateway', 'PAYMENT_GATEWAY_ERROR');
  }
}

// Structural Pattern: Adapter
class ExternalGatewayAdapter {
  constructor(gateway) {
    this.gateway = gateway;
  }

  processPayment(paymentRequest) {
    const response = this.gateway.processPayment(paymentRequest);
    if (this.gateway.providerName === 'ToyyibPay') {
      return {
        reference: response.billCode,
        status: response.paymentStatus === 'SUCCESS' ? 'SUCCEEDED' : 'FAILED',
        amount: response.paidAmount
      };
    }
    return response;
  }

  processRefund(refundRequest) {
    const response = this.gateway.processRefund(refundRequest);
    if (this.gateway.providerName === 'ToyyibPay') {
      return {
        reference: response.refundCode,
        status: response.refundStatus === 'SUCCESS' ? 'REFUNDED' : 'FAILED',
        amount: response.paidAmount
      };
    }
    return response;
  }
}

class RiskEngineService {
  constructor() {
    this.riskEngineId = IdGenerator.next('RISK');
    this.riskLevel = 'LOW';
  }

  checkTransactionRisk(customerId, amount, deviceId, ipAddress) {
    if (amount > 3000 || ipAddress.startsWith('10.0.0.')) this.riskLevel = 'HIGH';
    else if (amount > 1000) this.riskLevel = 'MEDIUM';
    else this.riskLevel = 'LOW';
    return this.riskLevel;
  }

  calculateRiskLevel() { return this.riskLevel; }
}

// Behavioral Pattern: Observer
class MessageBroker {
  constructor() {
    this.subscribers = new Map();
  }

  subscribe(eventType, subscriber) {
    if (!this.subscribers.has(eventType)) this.subscribers.set(eventType, []);
    this.subscribers.get(eventType).push(subscriber);
  }

  publish(eventType, payload) {
    const handlers = this.subscribers.get(eventType) || [];
    handlers.forEach(handler => handler.update(eventType, payload));
  }

  paymentSucceededEvent(payment) { this.publish('PAYMENT_SUCCEEDED', payment); }
  paymentFailedEvent(payment) { this.publish('PAYMENT_FAILED', payment); }
  fraudDetectedEvent(payment) { this.publish('FRAUD_DETECTED', payment); }
  refundSucceededEvent(refund) { this.publish('REFUND_SUCCEEDED', refund); }
}

class ExternalMailSMSGateway {
  constructor() {
    this.gatewayName = 'External Mail/SMS Gateway';
    this.deliveryStatus = 'READY';
  }

  sendNotification(message) {
    console.log(`[External Gateway] ${message}`);
  }

  retryDelivery() {
    this.deliveryStatus = 'RETRYING';
  }
}

class PaymentNotificationService {
  constructor(externalGateway) {
    this.notificationServiceId = IdGenerator.next('NOTI');
    this.notificationType = 'EMAIL_SMS';
    this.externalGateway = externalGateway;
  }

  update(eventType, payload) {
    switch (eventType) {
      case 'PAYMENT_SUCCEEDED':
        this.sendPaymentConfirmation(payload);
        break;
      case 'PAYMENT_FAILED':
        this.notifyPaymentFailed(payload);
        break;
      case 'FRAUD_DETECTED':
        this.notifyPaymentUnderReview(payload);
        break;
      case 'REFUND_SUCCEEDED':
        this.sendRefundConfirmation(payload);
        break;
    }
  }

  sendPaymentConfirmation(payment) {
    this.externalGateway.sendNotification(`Payment ${payment.reference} confirmed.`);
  }

  notifyPaymentFailed(payment) {
    this.externalGateway.sendNotification(`Payment failed for order ${payment.orderId}.`);
  }

  notifyPaymentUnderReview(payment) {
    this.externalGateway.sendNotification(`Payment under review for order ${payment.orderId}.`);
  }

  sendRefundConfirmation(refund) {
    this.externalGateway.sendNotification(`Refund ${refund.reference} completed.`);
  }
}

class PaymentOrderService {
  updateOrderStatus(orderId, status) {
    console.log(`[OrderService] Order ${orderId} updated to ${status}`);
  }

  keepOrderStatus(orderId) {
    console.log(`[OrderService] Order ${orderId} status unchanged.`);
  }
}

class PaymentService {
  constructor(gatewayAdapter, riskEngine, messageBroker, orderService) {
    this.paymentServiceId = IdGenerator.next('PAYSVC');
    this.paymentStatus = 'PENDING';
    this.refundStatus = 'NONE';
    this.retryCount = 0;
    this.gateway = gatewayAdapter;
    this.riskEngine = riskEngine;
    this.messageBroker = messageBroker;
    this.orderService = orderService;
  }

  submitPaymentRequest(paymentRequest) {
    return this.processPayment(paymentRequest);
  }

  processPayment(paymentRequest) {
    const risk = this.riskEngine.checkTransactionRisk(
      paymentRequest.customerId,
      paymentRequest.amount,
      paymentRequest.deviceId,
      paymentRequest.ipAddress
    );

    if (risk === 'HIGH') {
      this.paymentStatus = 'UNDER_REVIEW';
      this.messageBroker.fraudDetectedEvent(paymentRequest);
      this.orderService.keepOrderStatus(paymentRequest.orderId);
      return { status: 'UNDER_REVIEW' };
    }

    const result = this.gateway.processPayment(paymentRequest);
    this.paymentStatus = result.status;

    if (result.status === 'SUCCEEDED') {
      this.orderService.updateOrderStatus(paymentRequest.orderId, 'PAID');
      this.messageBroker.paymentSucceededEvent({ ...result, orderId: paymentRequest.orderId });
    } else {
      this.messageBroker.paymentFailedEvent({ ...result, orderId: paymentRequest.orderId });
    }

    return result;
  }

  handlePaymentFailure(paymentRequest) {
    this.retryCount += 1;
    if (this.retryCount <= 3) return this.retryPayment(paymentRequest);
    this.paymentStatus = 'FAILED';
    this.messageBroker.paymentFailedEvent(paymentRequest);
    return { status: 'FAILED' };
  }

  retryPayment(paymentRequest) {
    return this.processPayment(paymentRequest);
  }

  processRefund(refundRequest) {
    const result = this.gateway.processRefund(refundRequest);
    this.refundStatus = result.status;
    if (result.status === 'REFUNDED') this.messageBroker.refundSucceededEvent(result);
    return result;
  }
}

// ============================================================
// MODULE 5: Shipment Tracking & Fulfilment Service
// UML basis: Shipment, Carrier, TrackingEvent, DeliveryAttempt,
// ReturnShipment, Address, ShipmentService interface,
// NotificationService interface, WebhookGateway,
// ShipmentStatus, ShipmentType, ReturnStatus.
// Patterns:
// 1. Creational  - Factory Method: CarrierFactory
// 2. Structural  - Adapter: CarrierWebhookAdapter
// 3. Behavioral  - Observer: ShipmentStatusSubject
// ============================================================

const ShipmentStatus = Object.freeze({
  PENDING: 'PENDING',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERY_FAILED: 'DELIVERY_FAILED',
  DELIVERED: 'DELIVERED',
  DELIVERY_SCHEDULED: 'DELIVERY_SCHEDULED',
  RETURN_TO_SENDER: 'RETURN_TO_SENDER',
  LOST_IN_TRANSIT: 'LOST_IN_TRANSIT'
});

const ShipmentType = Object.freeze({
  OUTBOUND: 'OUTBOUND',
  RETURN: 'RETURN'
});

const ReturnStatus = Object.freeze({
  RETURN_INITIATED: 'RETURN_INITIATED',
  LABEL_GENERATED: 'LABEL_GENERATED',
  IN_TRANSIT: 'IN_TRANSIT',
  RETURN_RECEIVED: 'RETURN_RECEIVED',
  EXPIRED: 'EXPIRED',
  LOST_IN_TRANSIT: 'LOST_IN_TRANSIT'
});

class ShipmentAddress {
  constructor(street, city, postcode, country, contactName) {
    this.street = street;
    this.city = city;
    this.postcode = postcode;
    this.country = country;
    this.contactName = contactName;
  }

  validate() {
    return Boolean(this.street && this.city && this.postcode && this.country && this.contactName);
  }
}

class Carrier {
  constructor(carrierName, region, costPerKg, slaHours, webhookSecret) {
    this.carrierId = IdGenerator.next('CARRIER');
    this.carrierName = carrierName;
    this.region = region;
    this.costPerKg = costPerKg;
    this.slaHours = slaHours;
    this.webhookSecret = webhookSecret;
    this.active = true;
  }

  generateLabel() {
    return `LBL-${this.carrierName}-${Date.now()}`;
  }
}

class DHLCarrier extends Carrier {
  constructor() { super('DHL', 'MY', 8.5, 48, 'dhl-secret'); }
}

class JNTCarrier extends Carrier {
  constructor() { super('J&T Express', 'MY', 6.0, 36, 'jnt-secret'); }
}

class PosLajuCarrier extends Carrier {
  constructor() { super('PosLaju', 'MY', 5.5, 72, 'pos-secret'); }
}

// Creational Pattern: Factory Method
class CarrierFactory {
  static createCarrier(carrierCode) {
    switch (carrierCode) {
      case 'DHL': return new DHLCarrier();
      case 'JNT': return new JNTCarrier();
      case 'POSLAJU': return new PosLajuCarrier();
      default: throw new AppError('Unsupported carrier', 'CARRIER_NOT_SUPPORTED');
    }
  }
}

class TrackingEvent {
  constructor(shipmentId, status, location, carrierCode, eventCode) {
    this.eventId = IdGenerator.next('EVENT');
    this.shipmentId = shipmentId;
    this.status = status;
    this.location = location;
    this.timestamp = new Date();
    this.carrierCode = carrierCode;
    this.eventCode = eventCode;
  }

  isDuplicate(events) {
    return events.some(event => event.eventCode === this.eventCode && event.carrierCode === this.carrierCode);
  }
}

class DeliveryAttempt {
  constructor(shipmentId, failureReason, maxAttempts = 3) {
    this.attemptId = IdGenerator.next('ATTEMPT');
    this.shipmentId = shipmentId;
    this.attemptNumber = 1;
    this.failureReason = failureReason;
    this.attemptDateTime = new Date();
    this.maxAttempts = maxAttempts;
  }

  isMaxReached() {
    return this.attemptNumber >= this.maxAttempts;
  }
}

class Shipment {
  constructor(orderId, customerId, address, type = ShipmentType.OUTBOUND) {
    this.shipmentId = IdGenerator.next('SHP');
    this.orderId = orderId;
    this.customerId = customerId;
    this.trackingNumber = null;
    this.carrierId = null;
    this.status = ShipmentStatus.PENDING;
    this.type = type;
    this.createdAt = new Date();
    this.updatedAt = new Date();
    this.address = address;
    this.trackingEvents = [];
    this.deliveryAttempts = [];
  }

  updateStatus(status) {
    this.status = status;
    this.updatedAt = new Date();
  }

  assignCarrier(carrier) {
    this.carrierId = carrier.carrierId;
    this.trackingNumber = carrier.generateLabel();
  }

  addTrackingEvent(event) {
    if (!event.isDuplicate(this.trackingEvents)) {
      this.trackingEvents.push(event);
      this.updateStatus(event.status);
    }
  }
}

class ReturnShipment {
  constructor(originalShipmentId, warehouseId) {
    this.returnId = IdGenerator.next('RETURN');
    this.originalShipmentId = originalShipmentId;
    this.returnTrackingNumber = IdGenerator.next('RTN');
    this.labelUrl = null;
    this.returnStatus = ReturnStatus.RETURN_INITIATED;
    this.returnDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    this.warehouseId = warehouseId;
  }

  isExpired() {
    return new Date() > this.returnDeadline;
  }
}

// Structural Pattern: Adapter
class CarrierWebhookAdapter {
  static adapt(carrierName, rawEvent) {
    if (carrierName === 'DHL') {
      return {
        trackingNumber: rawEvent.awb,
        status: rawEvent.delivery_status,
        location: rawEvent.current_location,
        eventCode: rawEvent.event_id
      };
    }

    if (carrierName === 'J&T Express') {
      return {
        trackingNumber: rawEvent.tracking_id,
        status: rawEvent.status_text,
        location: rawEvent.hub,
        eventCode: rawEvent.scan_id
      };
    }

    if (carrierName === 'PosLaju') {
      return {
        trackingNumber: rawEvent.consignmentNo,
        status: rawEvent.event,
        location: rawEvent.branch,
        eventCode: rawEvent.eventCode
      };
    }

    throw new AppError('Unknown webhook format', 'WEBHOOK_FORMAT_ERROR');
  }
}

// Behavioral Pattern: Observer
class ShipmentStatusSubject {
  constructor() {
    this.observers = [];
  }

  subscribe(observer) {
    this.observers.push(observer);
  }

  notify(shipment) {
    this.observers.forEach(observer => observer.update(shipment));
  }
}

class ShipmentNotificationService {
  update(shipment) {
    this.notifyCustomer(shipment);
    this.notifyOperationTeam(shipment);
  }

  notifyCustomer(shipment) {
    console.log(`[Shipment Notification] Shipment ${shipment.trackingNumber} is now ${shipment.status}`);
  }

  notifyOperationTeam(shipment) {
    if (shipment.status === ShipmentStatus.DELIVERY_FAILED || shipment.status === ShipmentStatus.LOST_IN_TRANSIT) {
      console.log(`[Ops Alert] Shipment ${shipment.shipmentId} requires manual handling.`);
    }
  }

  sendReturnLabel(returnShipment) {
    console.log(`[Return Label] ${returnShipment.returnTrackingNumber}`);
  }

  sendRefundConfirm(returnShipment) {
    console.log(`[Refund Confirm] Return ${returnShipment.returnId} received.`);
  }
}

class WebhookGateway {
  constructor(hmacSecret) {
    this.hmacSecret = hmacSecret;
  }

  validateHMAC(signature) {
    return signature === this.hmacSecret;
  }

  checkIdempotency(event, shipment) {
    return !shipment.trackingEvents.some(item => item.eventCode === event.eventCode);
  }

  forwardEvent(event, shipmentService, carrierName) {
    return shipmentService.processWebhookEvent(carrierName, event);
  }
}

class ShipmentServiceImpl {
  constructor(notificationService) {
    this.shipments = [];
    this.returnShipments = [];
    this.notificationService = notificationService;
    this.statusSubject = new ShipmentStatusSubject();
    this.statusSubject.subscribe(notificationService);
  }

  createShipment(dto) {
    if (!dto.address.validate()) throw new AppError('Invalid shipment address', 'INVALID_SHIPMENT_ADDRESS');
    const shipment = new Shipment(dto.orderId, dto.customerId, dto.address, ShipmentType.OUTBOUND);
    const carrier = this.selectCarrier(dto.carrierCode || 'JNT');
    shipment.assignCarrier(carrier);
    shipment.addTrackingEvent(new TrackingEvent(shipment.shipmentId, ShipmentStatus.DELIVERY_SCHEDULED, 'Warehouse', carrier.carrierName, IdGenerator.next('EVT')));
    this.shipments.push(shipment);
    this.statusSubject.notify(shipment);
    return shipment;
  }

  updateStatus(shipmentId, status) {
    const shipment = this.trackShipment(shipmentId);
    shipment.updateStatus(status);
    this.statusSubject.notify(shipment);
    return shipment;
  }

  trackShipment(shipmentId) {
    const shipment = this.shipments.find(item => item.shipmentId === shipmentId || item.trackingNumber === shipmentId);
    if (!shipment) throw new AppError('Shipment not found', 'SHIPMENT_NOT_FOUND');
    return shipment;
  }

  handleFailedDelivery(shipmentId, reason) {
    const shipment = this.trackShipment(shipmentId);
    const attempt = new DeliveryAttempt(shipment.shipmentId, reason);
    shipment.deliveryAttempts.push(attempt);
    shipment.updateStatus(attempt.isMaxReached() ? ShipmentStatus.RETURN_TO_SENDER : ShipmentStatus.DELIVERY_FAILED);
    this.statusSubject.notify(shipment);
    return shipment;
  }

  createReturn(dto) {
    const shipment = this.trackShipment(dto.originalShipmentId);
    const returnShipment = new ReturnShipment(shipment.shipmentId, dto.warehouseId);
    returnShipment.returnStatus = ReturnStatus.LABEL_GENERATED;
    this.returnShipments.push(returnShipment);
    this.notificationService.sendReturnLabel(returnShipment);
    return returnShipment;
  }

  processWebhookEvent(carrierName, rawEvent) {
    const standardEvent = CarrierWebhookAdapter.adapt(carrierName, rawEvent);
    const shipment = this.trackShipment(standardEvent.trackingNumber);
    const event = new TrackingEvent(
      shipment.shipmentId,
      standardEvent.status,
      standardEvent.location,
      carrierName,
      standardEvent.eventCode
    );
    shipment.addTrackingEvent(event);
    this.statusSubject.notify(shipment);
    return shipment;
  }

  selectCarrier(carrierCode) {
    return CarrierFactory.createCarrier(carrierCode);
  }
}

// ============================================================
// Shared Customer and Admin classes used by UI/service layer
// ============================================================

class Customer {
  constructor(fullName, email, phoneNumber) {
    this.customerId = IdGenerator.next('CUST');
    this.fullName = fullName;
    this.email = email;
    this.phoneNumber = phoneNumber;
  }

  browseCategory(categoryId, catalogService) { return catalogService.getProductsByCategory(categoryId); }
  searchProduct(keyword, catalogService) { return catalogService.searchProducts(keyword); }
  viewProduct(productId, catalogService) { return catalogService.viewProductDetails(productId); }
  viewRecommendation(catalogService) { return catalogService.getRecommendedProducts(this.customerId); }
}

class Admin {
  constructor(adminName) {
    this.adminId = IdGenerator.next('ADMIN');
    this.adminName = adminName;
  }

  createProduct(product, catalogService) { return catalogService.createProduct(product); }
  updateProduct(product, catalogService) { return catalogService.updateProduct(product); }
  deleteProduct(productId, catalogService) { return catalogService.deleteProduct(productId); }
  submitRefundRequest(orderId, paymentService) { return paymentService.processRefund({ orderId, amount: 30 }); }
}

// ============================================================
// Demo Runner: shows all modules working together.
// You can remove this part when pasting code samples into the report.
// ============================================================

function demoWholeSystem() {
  console.log('\n--- MODULE 1: Authentication ---');
  const authFacade = new AuthFacade();
  const user = authFacade.register({ name: 'Ali Tan', email: 'ali@example.com', password: 'Password123' });
  const verificationToken = [...authFacade.tokenStore.tokens.values()].find(t => t instanceof EmailVerificationToken);
  authFacade.verifyEmail(verificationToken.tokenHash);
  const tokenPair = authFacade.login({ email: 'ali@example.com', password: 'Password123', ipAddress: '192.168.1.1' });
  console.log(tokenPair);

  console.log('\n--- MODULE 2: Product Catalog ---');
  const repository = new ProductRepository();
  const cachedRepository = new CachedProductRepositoryProxy(repository);
  const recommendationEngine = new RecommendationEngine(new TrendingRecommendationStrategy());
  const catalogService = new ProductCatalogService(cachedRepository, recommendationEngine);
  const admin = new Admin('System Admin');
  const category = new Category('Electronics');
  const product = new ProductBuilder()
    .setName('Wireless Keyboard')
    .setDescription('Macaron purple wireless keyboard')
    .setPrice(99.9)
    .setStock(20)
    .setCategory(category.categoryId)
    .setImage('/images/keyboard.png')
    .build();
  admin.createProduct(product, catalogService);
  console.log(catalogService.searchProducts('keyboard'));

  console.log('\n--- MODULE 3: Cart & Order ---');
  const customer = new Customer('Ali Tan', 'ali@example.com', '0123456789');
  const cartOrderService = new CartOrderService();
  const cart = cartOrderService.getOrCreateCart(customer.customerId);
  cart.addItem(product.productId, product.productName, 2, product.price);
  const discount = new Discount('MACARON10', 'PERCENTAGE', 10, new Date(Date.now() + 86400000));
  cartOrderService.applyDiscount(customer.customerId, discount);
  const address = new Address({
    recipientName: 'Ali Tan', phoneNumber: '0123456789', street: '123 Jalan UTM',
    city: 'Johor Bahru', state: 'Johor', postalCode: '81310', country: 'Malaysia'
  });
  const order = cartOrderService.checkout(customer.customerId, address, 'CARD');
  console.log(order);

  console.log('\n--- MODULE 4: Payment ---');
  const gateway = PaymentGatewayFactory.createGateway('TOYYIBPAY');
  const adapter = new ExternalGatewayAdapter(gateway);
  const broker = new MessageBroker();
  const paymentNotification = new PaymentNotificationService(new ExternalMailSMSGateway());
  broker.subscribe('PAYMENT_SUCCEEDED', paymentNotification);
  broker.subscribe('PAYMENT_FAILED', paymentNotification);
  broker.subscribe('FRAUD_DETECTED', paymentNotification);
  broker.subscribe('REFUND_SUCCEEDED', paymentNotification);
  const paymentService = new PaymentService(adapter, new RiskEngineService(), broker, new PaymentOrderService());
  const paymentResult = paymentService.processPayment({
    orderId: order.orderId, customerId: customer.customerId, amount: order.totalAmount,
    deviceId: 'WEB-001', ipAddress: '192.168.1.10'
  });
  console.log(paymentResult);

  console.log('\n--- MODULE 5: Shipment ---');
  const shipmentService = new ShipmentServiceImpl(new ShipmentNotificationService());
  const shipment = shipmentService.createShipment({
    orderId: order.orderId,
    customerId: customer.customerId,
    address: new ShipmentAddress('123 Jalan UTM', 'Johor Bahru', '81310', 'Malaysia', 'Ali Tan'),
    carrierCode: 'DHL'
  });
  shipmentService.processWebhookEvent('DHL', {
    awb: shipment.trackingNumber,
    delivery_status: ShipmentStatus.OUT_FOR_DELIVERY,
    current_location: 'DHL Johor Hub',
    event_id: 'DHL-EVT-001'
  });
  console.log(shipmentService.trackShipment(shipment.trackingNumber));

  return { authFacade, catalogService, cartOrderService, paymentService, shipmentService };
}

// Uncomment this line to test the sample in Node.js:
// demoWholeSystem();

export {
  AuthFacade,
  User,
  TokenFactory,
  Product,
  ProductBuilder,
  ProductCatalogService,
  ProductRepository,
  CachedProductRepositoryProxy,
  RecommendationEngine,
  TrendingRecommendationStrategy,
  ShoppingCart,
  CartItem,
  Discount,
  Order,
  OrderFactory,
  CartOrderService,
  PaymentService,
  PaymentGatewayFactory,
  ExternalGatewayAdapter,
  MessageBroker,
  PaymentNotificationService,
  ShipmentServiceImpl,
  CarrierFactory,
  CarrierWebhookAdapter,
  ShipmentStatusSubject,
  ShipmentAddress,
  demoWholeSystem
};
