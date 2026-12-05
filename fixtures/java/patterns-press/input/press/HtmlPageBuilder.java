package press;

public class HtmlPageBuilder implements PageBuilder {
    private final StringBuilder out = new StringBuilder();

    @Override
    public void header(String text) {
        out.append("<h1>").append(text).append("</h1>");
    }

    @Override
    public void paragraph(String text) {
        out.append("<p>").append(text).append("</p>");
    }

    @Override
    public void footer(String text) {
        out.append("<footer>").append(text).append("</footer>");
    }

    @Override
    public Page result() {
        return new Page(out.toString());
    }
}
