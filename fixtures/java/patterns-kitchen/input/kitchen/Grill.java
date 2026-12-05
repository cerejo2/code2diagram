package kitchen;

public class Grill implements BakingMode {
    @Override
    public int minutesFor(int grams) {
        return grams / 60 + 5;
    }
}
