package texteditor;

import java.util.ArrayList;
import java.util.List;

public class MenuGroup extends MenuEntry {
    private final List<MenuEntry> entries = new ArrayList<>();

    public MenuGroup(String title) {
        super(title);
    }

    public MenuGroup add(MenuEntry entry) {
        entries.add(entry);
        return this;
    }

    @Override
    public int count() {
        int n = 0;
        for (MenuEntry e : entries) {
            n += e.count();
        }
        return n;
    }
}
