package texteditor;

public abstract class MenuEntry {
    private final String title;

    protected MenuEntry(String title) {
        this.title = title;
    }

    public String getTitle() {
        return title;
    }

    public abstract int count();
}
