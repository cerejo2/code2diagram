package transit;

import java.util.ArrayList;
import java.util.List;

public class Station {
    private final List<Display> displays = new ArrayList<>();
    private String nextArrival = "";

    public void attach(Display display) {
        displays.add(display);
    }

    public void arrive(String bus) {
        nextArrival = bus;
        refresh();
    }

    private void refresh() {
        for (Display d : displays) {
            d.show(nextArrival);
        }
    }
}
