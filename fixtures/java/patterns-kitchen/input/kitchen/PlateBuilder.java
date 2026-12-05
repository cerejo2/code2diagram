package kitchen;

import java.util.ArrayList;
import java.util.List;

public class PlateBuilder {
    private final List<String> items = new ArrayList<>();

    public PlateBuilder main(String dish) {
        items.add(0, dish);
        return this;
    }

    public PlateBuilder side(String dish) {
        items.add(dish);
        return this;
    }

    public Plate serve() {
        return new Plate(List.copyOf(items));
    }
}
