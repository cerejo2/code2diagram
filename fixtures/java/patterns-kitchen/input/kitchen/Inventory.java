package kitchen;

public enum Inventory {
    INSTANCE;

    private int plates = 40;

    public int takePlate() {
        return --plates;
    }
}
