package texteditor;

public class Cursor {
    private int position;
    private int anchor;

    public Cursor moveTo(int position) {
        this.position = position;
        return this;
    }

    public Cursor extendBy(int chars) {
        this.position += chars;
        return this;
    }

    public Cursor dropAnchor() {
        this.anchor = position;
        return this;
    }

    public Range selection() {
        return new Range(Math.min(anchor, position), Math.max(anchor, position));
    }
}
