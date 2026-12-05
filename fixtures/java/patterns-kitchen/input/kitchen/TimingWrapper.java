package kitchen;

public class TimingWrapper implements Timer {
    private final Timer timer;
    private long startedAt;

    public TimingWrapper(Timer timer) {
        this.timer = timer;
    }

    @Override
    public void start(int minutes) {
        startedAt = System.currentTimeMillis();
        timer.start(minutes);
    }
}
