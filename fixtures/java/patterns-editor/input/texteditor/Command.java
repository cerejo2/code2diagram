package texteditor;

public interface Command {
    void run();

    void undo();
}
