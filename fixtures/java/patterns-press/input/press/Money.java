package press;

public final class Money {
    private final long cents;

    public Money(long cents) {
        this.cents = cents;
    }

    public Money copy() {
        return new Money(cents);
    }

    public Money plus(Money other) {
        return new Money(cents + other.cents);
    }
}
