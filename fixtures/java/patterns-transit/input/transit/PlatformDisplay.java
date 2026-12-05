package transit;

public class PlatformDisplay extends Display {
    private final int platform;

    public PlatformDisplay(int platform) {
        this.platform = platform;
    }

    @Override
    public void show(String nextBus) {
        System.out.println("platform " + platform + ": " + nextBus);
    }
}
