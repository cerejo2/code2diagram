package kitchen;

public class Salad implements Dish {
    private final int bowls;

    public Salad(int bowls) {
        this.bowls = bowls;
    }

    @Override
    public String name() {
        return "salad";
    }

    @Override
    public int portions() {
        return bowls;
    }
}
