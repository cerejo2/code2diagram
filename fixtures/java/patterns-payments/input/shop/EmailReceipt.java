package shop;

public class EmailReceipt implements Receipt {
    @Override
    public void deliver(String text) {
        System.out.println("mail: " + text);
    }
}
