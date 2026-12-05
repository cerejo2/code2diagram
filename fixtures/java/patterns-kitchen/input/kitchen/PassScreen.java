package kitchen;

public class PassScreen implements Screen {
    @Override
    public void dishReady(String dish) {
        System.out.println("pass: " + dish);
    }
}
