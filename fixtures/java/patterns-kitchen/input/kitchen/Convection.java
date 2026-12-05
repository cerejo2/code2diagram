package kitchen;

public class Convection implements BakingMode {
    @Override
    public int minutesFor(int grams) {
        return grams / 40;
    }
}
