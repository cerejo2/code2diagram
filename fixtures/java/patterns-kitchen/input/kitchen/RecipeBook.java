package kitchen;

import java.util.HashMap;
import java.util.Map;

public class RecipeBook {
    private final Map<String, Recipe> recipes = new HashMap<>();

    public void keep(String key, Recipe recipe) {
        recipes.put(key, recipe);
    }

    public Recipe borrow(String key) {
        return recipes.get(key).copy();
    }
}
