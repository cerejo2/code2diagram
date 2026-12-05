package kitchen;

public class Oven {
    private BakingMode mode;

    public Oven(BakingMode mode) {
        this.mode = mode;
    }

    public void setMode(BakingMode mode) {
        this.mode = mode;
    }

    public int bake(int grams) {
        return mode.minutesFor(grams);
    }
}
