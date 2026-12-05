package shop;

public class LegacyBank {
    public int debit(String accountNumber, double euros) {
        return euros > 0 ? 0 : 1;
    }

    public void reverse(String reference) {
        System.out.println("reversed " + reference);
    }
}
