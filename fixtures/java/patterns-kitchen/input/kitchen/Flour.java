package kitchen;

public class Flour extends Ingredient {
    @Override
    public void refill() {
        grams = 5000;
    }
}
