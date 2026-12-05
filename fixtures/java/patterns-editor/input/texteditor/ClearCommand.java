package texteditor;

public class ClearCommand implements Command {
    private final StringBuilder buffer;
    private String saved = "";

    public ClearCommand(StringBuilder buffer) {
        this.buffer = buffer;
    }

    @Override
    public void run() {
        saved = buffer.toString();
        buffer.setLength(0);
    }

    @Override
    public void undo() {
        buffer.append(saved);
    }
}
