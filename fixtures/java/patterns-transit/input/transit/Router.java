package transit;

import java.util.List;

public class Router {
    private final PathFinder finder;

    public Router(PathFinder finder) {
        this.finder = finder;
    }

    public String describe(String from, String to) {
        List<String> stops = finder.find(from, to);
        return String.join(" - ", stops);
    }
}
