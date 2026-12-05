package shop;

public class RetryingGateway implements PaymentGateway {
    private final PaymentGateway inner;
    private final int attempts;

    public RetryingGateway(PaymentGateway inner, int attempts) {
        this.inner = inner;
        this.attempts = attempts;
    }

    @Override
    public boolean charge(String account, long cents) {
        for (int i = 0; i < attempts; i++) {
            if (inner.charge(account, cents)) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void refund(String transaction) {
        inner.refund(transaction);
    }
}
