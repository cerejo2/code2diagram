package texteditor;

public class Snippet {
    private String body;

    public Snippet(String body) {
        this.body = body;
    }

    public Snippet copy() {
        return new Snippet(body);
    }

    public void rename(String newBody) {
        body = newBody;
    }
}
