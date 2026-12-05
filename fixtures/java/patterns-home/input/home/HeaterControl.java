package home;

public class HeaterControl implements TemperatureListener {
    private boolean on;

    @Override
    public void onChange(double celsius) {
        on = celsius < 19.0;
    }

    public boolean isOn() {
        return on;
    }
}
