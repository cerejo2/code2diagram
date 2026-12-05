package transit;

import java.util.List;

public final class Route {
    public static final Route NONE = new Route(List.of());
    private final List<String> stops;

    private Route(List<String> stops) {
        this.stops = stops;
    }

    public static Route of(String... stops) {
        return new Route(List.of(stops));
    }

    public int length() {
        return stops.size();
    }
}
