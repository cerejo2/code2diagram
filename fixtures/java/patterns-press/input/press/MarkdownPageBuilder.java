package press;

public class MarkdownPageBuilder implements PageBuilder {
    private final StringBuilder out = new StringBuilder();

    @Override
    public void header(String text) {
        out.append("# ").append(text).append("\n\n");
    }

    @Override
    public void paragraph(String text) {
        out.append(text).append("\n\n");
    }

    @Override
    public void footer(String text) {
        out.append("---\n").append(text);
    }

    @Override
    public Page result() {
        return new Page(out.toString());
    }
}
