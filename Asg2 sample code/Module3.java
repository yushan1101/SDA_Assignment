// ============================================================
// Module 3: Cart & Order Management
// Code Sample: Factory Method + Composite + State
// ============================================================

import java.util.ArrayList;
import java.util.List;


// ============================================================
// Composite Pattern: Component interface for cart calculation
// ============================================================
interface CartComponent {
    double calculateTotal(); // Common operation for both item and cart
}


// ============================================================
// Composite Pattern: Leaf class
// CartItem has no child object, so it calculates only its own total.
// ============================================================
class CartItem implements CartComponent {
    private String productName;
    private int quantity;
    private double unitPrice;

    public CartItem(String productName, int quantity, double unitPrice) {
        this.productName = productName;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
    }

    @Override
    public double calculateTotal() {
        return quantity * unitPrice; // Leaf calculation: one item line total
    }
}


// ============================================================
// Composite Pattern: Composite class
// ShoppingCart contains many CartItem objects.
// ============================================================
class ShoppingCart implements CartComponent {
    private List<CartItem> items = new ArrayList<>();
    private double discountAmount;

    public void addItem(CartItem item) {
        items.add(item);
    }

    public void applyDiscount(double discountAmount) {
        this.discountAmount = discountAmount;
    }

    @Override
    public double calculateTotal() {
        double subtotal = 0.0;

        // Composite Pattern:
        // The cart does not calculate each item manually.
        // It asks every child CartItem to perform calculateTotal().
        for (CartItem item : items) {
            subtotal += item.calculateTotal();
        }

        return subtotal - discountAmount; // Cart-level total after discount
    }

    public List<CartItem> getItems() {
        return items;
    }

    public boolean isEmpty() {
        return items.isEmpty();
    }
}


// ============================================================
// State Pattern: Abstract state
// Each order status will define its own behaviour.
// ============================================================
abstract class OrderState {
    public abstract String getName();
    public abstract void pay(Order order);
    public abstract void cancel(Order order);
}


// ============================================================
// State Pattern: Concrete state
// Pending order can be paid or cancelled.
// ============================================================
class PendingState extends OrderState {
    @Override
    public String getName() {
        return "PENDING"; // State name shown in order history
    }

    @Override
    public void pay(Order order) {
        order.setState(new PaidState()); // State transition: Pending -> Paid
    }

    @Override
    public void cancel(Order order) {
        order.setState(new CancelledState()); // State transition: Pending -> Cancelled
    }
}


// ============================================================
// State Pattern: Concrete state
// Paid order can no longer be paid again, but can be cancelled before delivery.
// ============================================================
class PaidState extends OrderState {
    @Override
    public String getName() {
        return "PAID";
    }

    @Override
    public void pay(Order order) {
        throw new IllegalStateException("Order is already paid.");
    }

    @Override
    public void cancel(Order order) {
        order.setState(new CancelledState()); // State transition: Paid -> Cancelled
    }
}


// ============================================================
// State Pattern: Concrete state
// Cancelled order blocks further payment or cancellation.
// ============================================================
class CancelledState extends OrderState {
    @Override
    public String getName() {
        return "CANCELLED";
    }

    @Override
    public void pay(Order order) {
        throw new IllegalStateException("Cancelled order cannot be paid.");
    }

    @Override
    public void cancel(Order order) {
        throw new IllegalStateException("Order is already cancelled.");
    }
}


// ============================================================
// Order class uses the State Pattern.
// The behaviour of payOrder() and cancelOrder() depends on state.
// ============================================================
class Order {
    private String orderId;
    private double totalAmount;

    // State Pattern:
    // Order keeps a reference to the current state object.
    private OrderState state;

    public Order(String orderId, double totalAmount) {
        this.orderId = orderId;
        this.totalAmount = totalAmount;

        // State Pattern:
        // New order always starts as PendingState.
        this.state = new PendingState();
    }

    public void payOrder() {
        state.pay(this); // Delegates payment behaviour to current state
    }

    public void cancelOrder() {
        state.cancel(this); // Delegates cancellation behaviour to current state
    }

    public void setState(OrderState state) {
        this.state = state; // Runtime state change
    }

    public String getOrderStatus() {
        return state.getName();
    }

    public double getTotalAmount() {
        return totalAmount;
    }
}


// ============================================================
// Factory Method Pattern: Factory class
// OrderFactory controls how an Order object is created.
// ============================================================
class OrderFactory {

    public static Order createOrder(ShoppingCart cart) {
        // Factory Method Pattern:
        // The factory validates required data before object creation.
        if (cart.isEmpty()) {
            throw new IllegalArgumentException("Cannot create order from empty cart.");
        }

        // Factory Method Pattern:
        // The factory calculates the total using the cart object.
        double totalAmount = cart.calculateTotal();

        // Factory Method Pattern:
        // The factory creates the final Order object in one place.
        return new Order("ORD-1001", totalAmount);
    }
}


// ============================================================
// Customer class
// Customer uses OrderFactory instead of directly creating Order.
// ============================================================
class Customer {
    private ShoppingCart cart = new ShoppingCart();
    private List<Order> orderHistory = new ArrayList<>();

    public void addItemToCart(CartItem item) {
        cart.addItem(item);
    }

    public Order checkout() {
        // Factory Method Pattern:
        // Customer delegates order creation to OrderFactory.
        Order order = OrderFactory.createOrder(cart);

        orderHistory.add(order);
        return order;
    }
}


// ============================================================
// Demo
// ============================================================
public class Module3 {
    public static void main(String[] args) {
        Customer customer = new Customer();

        customer.addItemToCart(new CartItem("Wireless Keyboard", 2, 89.90));
        customer.addItemToCart(new CartItem("USB-C Mouse", 1, 49.90));

        Order order = customer.checkout();

        System.out.println("Order total: RM" + order.getTotalAmount());
        System.out.println("Initial status: " + order.getOrderStatus());

        order.payOrder();
        System.out.println("After payment: " + order.getOrderStatus());

        order.cancelOrder();
        System.out.println("After cancellation: " + order.getOrderStatus());
    }
}