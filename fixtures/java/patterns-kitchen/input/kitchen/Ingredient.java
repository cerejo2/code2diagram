package kitchen;

public abstract class Ingredient {
    protected int grams;

    public abstract void refill();

    public int getGrams() {
        return grams;
    }
}
