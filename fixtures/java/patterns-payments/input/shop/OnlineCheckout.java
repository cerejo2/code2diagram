package shop;

public class OnlineCheckout extends Checkout {
    @Override
    protected Receipt createReceipt() {
        return new EmailReceipt();
    }
}
