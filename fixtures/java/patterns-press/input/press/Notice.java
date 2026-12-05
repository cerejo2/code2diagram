package press;

public abstract class Notice {
    protected final Channel channel;

    protected Notice(Channel channel) {
        this.channel = channel;
    }

    public abstract void send(String text);
}
