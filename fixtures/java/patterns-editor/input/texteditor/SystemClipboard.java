package texteditor;

public class SystemClipboard {
    private String content = "";

    public void setContents(String text) {
        content = text;
    }

    public String getContents() {
        return content;
    }
}
