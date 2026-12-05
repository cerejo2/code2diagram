package press;

public class EmailChannel implements Channel {
    @Override
    public void deliver(String message) {
        System.out.println("email: " + message);
    }
}
