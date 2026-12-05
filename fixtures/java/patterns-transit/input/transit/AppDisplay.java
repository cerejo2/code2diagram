package transit;

public class AppDisplay extends Display {
    private String last = "";

    @Override
    public void show(String nextBus) {
        last = nextBus;
    }

    public String getLast() {
        return last;
    }
}
