package press;

public class Editor {
    private final PageBuilder builder;

    public Editor(PageBuilder builder) {
        this.builder = builder;
    }

    public Page compose(Article article, String text) {
        builder.header(article.getTitle());
        builder.paragraph(text);
        builder.footer("by " + article.getAuthor());
        return builder.result();
    }
}
