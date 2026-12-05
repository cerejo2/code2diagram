package club;

public class Member extends Person {
    private final int since;

    public Member(String name, int since) {
        super(name);
        this.since = since;
    }

    @Override
    public String greet() {
        return "Hi, " + getName() + ", member since " + since;
    }
}
