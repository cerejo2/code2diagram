package shop;

public class LegacyBankAdapter implements PaymentGateway {
    private final LegacyBank bank;

    public LegacyBankAdapter(LegacyBank bank) {
        this.bank = bank;
    }

    @Override
    public boolean charge(String account, long cents) {
        return bank.debit(account, cents / 100.0) == 0;
    }

    @Override
    public void refund(String transaction) {
        bank.reverse(transaction);
    }
}
