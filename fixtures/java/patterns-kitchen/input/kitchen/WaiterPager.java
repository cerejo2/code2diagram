package kitchen;

public class WaiterPager implements Screen {
    private int pages;

    @Override
    public void dishReady(String dish) {
        pages++;
    }
}
