package transit;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class ShortestPath implements PathFinder {
    private final Map<String, List<String>> cache = new HashMap<>();

    @Override
    public List<String> find(String from, String to) {
        return cache.computeIfAbsent(from + ">" + to, k -> List.of(from, to));
    }
}
