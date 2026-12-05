package texteditor;

public interface Clipboard {
    void put(String text);

    String take();
}
