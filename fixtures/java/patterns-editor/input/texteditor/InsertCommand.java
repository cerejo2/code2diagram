package texteditor;

public class InsertCommand implements Command {
    private final StringBuilder buffer;
    private final String text;

    public InsertCommand(StringBuilder buffer, String text) {
        this.buffer = buffer;
        this.text = text;
    }

    @Override
    public void run() {
        buffer.append(text);
    }

    @Override
    public void undo() {
        buffer.setLength(buffer.length() - text.length());
    }
}
