package kitchen;

import java.util.ArrayList;
import java.util.List;

public class Pantry {
    private final List<Ingredient> items = new ArrayList<>();
    private int restocks;

    public void stock(Ingredient item) {
        items.add(item);
    }

    public void restockAll() {
        for (Ingredient i : items) {
            i.refill();
        }
        restocks++;
    }

    public int getRestocks() {
        return restocks;
    }
}
