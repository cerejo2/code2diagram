package texteditor;

import java.util.HashMap;
import java.util.Map;

public class SnippetLibrary {
    private final Map<String, Snippet> snippets = new HashMap<>();

    public void save(String key, Snippet snippet) {
        snippets.put(key, snippet);
    }

    public Snippet take(String key) {
        return snippets.get(key).copy();
    }
}
