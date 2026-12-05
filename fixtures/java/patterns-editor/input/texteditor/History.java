package texteditor;

import java.util.ArrayDeque;
import java.util.Deque;

public class History {
    private final Deque<Command> done = new ArrayDeque<>();

    public void execute(Command command) {
        command.run();
        done.push(command);
    }

    public void undoAll() {
        for (Command c : done) {
            c.undo();
        }
        done.clear();
    }
}
