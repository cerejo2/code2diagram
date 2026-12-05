package texteditor;

public class MenuAction extends MenuEntry {
    public MenuAction(String title) {
        super(title);
    }

    @Override
    public int count() {
        return 1;
    }
}
