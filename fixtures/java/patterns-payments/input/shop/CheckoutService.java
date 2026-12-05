package shop;

public class CheckoutService implements Startable {
    private final OrderRepository repository;

    public CheckoutService(OrderRepository repository) {
        this.repository = repository;
    }

    @Override
    public void start() {
        repository.open();
    }

    @Override
    public void stop() {
        repository.close();
    }
}
