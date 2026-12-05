package press;

public interface PageBuilder {
    void header(String text);

    void paragraph(String text);

    void footer(String text);

    Page result();
}
