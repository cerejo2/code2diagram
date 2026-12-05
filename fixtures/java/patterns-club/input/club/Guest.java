package club;

public class Guest extends Person {
    public Guest(String name) {
        super(name);
    }

    @Override
    public String greet() {
        return "Welcome, " + getName();
    }
}
