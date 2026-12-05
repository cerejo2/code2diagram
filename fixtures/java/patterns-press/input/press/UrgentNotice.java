package press;

public class UrgentNotice extends Notice {
    public UrgentNotice(Channel channel) {
        super(channel);
    }

    @Override
    public void send(String text) {
        channel.deliver("URGENT: " + text);
    }
}
