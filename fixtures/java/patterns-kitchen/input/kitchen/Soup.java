package kitchen;

public class Soup implements Dish {
    private final String base;
    private final int litres;

    public Soup(String base, int litres) {
        this.base = base;
        this.litres = litres;
    }

    @Override
    public String name() {
        return base + " soup";
    }

    @Override
    public int portions() {
        return litres * 4;
    }
}
