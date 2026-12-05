package kitchen;

import java.util.ArrayList;
import java.util.List;

public class Kitchen {
    private final List<Screen> screens = new ArrayList<>();
    private String lastDish;

    public void connect(Screen screen) {
        screens.add(screen);
    }

    public void ready(String dish) {
        lastDish = dish;
        for (Screen s : screens) {
            s.dishReady(dish);
        }
    }

    public String getLastDish() {
        return lastDish;
    }
}
