package shop;

public class PaperReceipt implements Receipt {
    @Override
    public void deliver(String text) {
        System.out.println("print: " + text);
    }
}
