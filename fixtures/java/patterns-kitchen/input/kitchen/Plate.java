package kitchen;

import java.util.List;

public class Plate {
    private final List<String> items;

    public Plate(List<String> items) {
        this.items = items;
    }

    public List<String> getItems() {
        return items;
    }
}
