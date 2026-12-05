package press;

import java.util.HashMap;
import java.util.Map;

public class LayoutCatalog {
    private final Map<String, Layout> layouts = new HashMap<>();

    public void register(String name, Layout layout) {
        layouts.put(name, layout);
    }

    public Layout get(String name) {
        return layouts.get(name).clone();
    }
}
