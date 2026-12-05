package texteditor;

public class PlainView extends TextView {
    private final String text;

    public PlainView(String text) {
        this.text = text;
    }

    @Override
    public String render() {
        return text;
    }
}
