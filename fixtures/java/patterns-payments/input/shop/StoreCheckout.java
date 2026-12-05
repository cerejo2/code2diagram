package shop;

public class StoreCheckout extends Checkout {
    @Override
    protected Receipt createReceipt() {
        return new PaperReceipt();
    }
}
