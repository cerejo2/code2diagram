package texteditor;

public class BorderView extends ViewDecorator {
    public BorderView(TextView inner) {
        super(inner);
    }

    @Override
    public String render() {
        return "[" + inner.render() + "]";
    }
}
