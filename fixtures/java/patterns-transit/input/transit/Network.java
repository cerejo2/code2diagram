package transit;

public class Network {
    private static final Network INSTANCE = new Network();
    private int lines;

    private Network() {
    }

    public static Network get() {
        return INSTANCE;
    }

    public void addLine() {
        lines++;
    }

    public int lineCount() {
        return lines;
    }
}
