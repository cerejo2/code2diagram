package press;

import java.util.ArrayList;
import java.util.List;

public class DigestNotice extends Notice {
    private final List<String> pending = new ArrayList<>();

    public DigestNotice(Channel channel) {
        super(channel);
    }

    @Override
    public void send(String text) {
        pending.add(text);
        if (pending.size() >= 5) {
            channel.deliver(String.join("\n", pending));
            pending.clear();
        }
    }
}
