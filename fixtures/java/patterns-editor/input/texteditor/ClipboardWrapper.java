package texteditor;

public class ClipboardWrapper implements Clipboard {
    private final SystemClipboard system;

    public ClipboardWrapper(SystemClipboard system) {
        this.system = system;
    }

    @Override
    public void put(String text) {
        system.setContents(text);
    }

    @Override
    public String take() {
        return system.getContents();
    }
}
