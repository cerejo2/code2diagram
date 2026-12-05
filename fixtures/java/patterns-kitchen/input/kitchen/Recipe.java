package kitchen;

public class Recipe {
    private Dish main;
    private final String title;

    public Recipe(String title, Dish main) {
        this.title = title;
        this.main = main;
    }

    public void setMain(Dish main) {
        this.main = main;
    }

    public String summary() {
        return title + ": " + main.name() + " for " + main.portions();
    }

    public Recipe copy() {
        return new Recipe(title, main);
    }
}
