package shop;

public interface PaymentGateway {
    boolean charge(String account, long cents);

    void refund(String transaction);
}
