package shop;

public class TerminalGateway extends CardTerminal implements PaymentGateway {
    @Override
    public boolean charge(String account, long cents) {
        return swipe(account, cents);
    }

    @Override
    public void refund(String transaction) {
        throw new UnsupportedOperationException("card terminals cannot refund");
    }
}
