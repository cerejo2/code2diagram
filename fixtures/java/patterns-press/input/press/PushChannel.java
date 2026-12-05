package press;

public class PushChannel implements Channel {
    @Override
    public void deliver(String message) {
        System.out.println("push: " + message);
    }
}
