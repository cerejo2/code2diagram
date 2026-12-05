package texteditor;

public class LineNumberView extends ViewDecorator {
    public LineNumberView(TextView inner) {
        super(inner);
    }

    @Override
    public String render() {
        String[] lines = inner.render().split("\n");
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < lines.length; i++) {
            out.append(i + 1).append(' ').append(lines[i]).append('\n');
        }
        return out.toString();
    }
}
