package texteditor;

public abstract class ViewDecorator extends TextView {
    protected final TextView inner;

    protected ViewDecorator(TextView inner) {
        this.inner = inner;
    }
}
