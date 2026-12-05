package kitchen;

public class Butter extends Ingredient {
    @Override
    public void refill() {
        grams = 1000;
    }
}
