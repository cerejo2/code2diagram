package club;

public class Ticket {
    private final Person holder;
    private final int number;

    public Ticket(Person holder, int number) {
        this.holder = holder;
        this.number = number;
    }

    public static Ticket forGuest(String name, int number) {
        return new Ticket(new Guest(name), number);
    }

    public String label() {
        return "#" + number + " " + holder.getName();
    }
}
