package shop;

public abstract class Checkout {
    public void finish(long totalCents) {
        Receipt receipt = createReceipt();
        receipt.deliver("total " + totalCents / 100.0);
    }

    protected abstract Receipt createReceipt();
}
