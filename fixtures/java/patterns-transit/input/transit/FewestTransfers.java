package transit;

import java.util.List;

public class FewestTransfers implements PathFinder {
    private int searches;

    @Override
    public List<String> find(String from, String to) {
        searches++;
        return List.of(from, "hub", to);
    }
}
