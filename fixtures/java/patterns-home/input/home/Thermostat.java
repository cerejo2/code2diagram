package home;

import java.util.ArrayList;
import java.util.List;

public class Thermostat {
    private final List<TemperatureListener> listeners = new ArrayList<>();
    private double celsius;

    public void addListener(TemperatureListener listener) {
        listeners.add(listener);
    }

    public void removeListener(TemperatureListener listener) {
        listeners.remove(listener);
    }

    public void setTemperature(double celsius) {
        this.celsius = celsius;
        listeners.forEach(l -> l.onChange(celsius));
    }

    public double getTemperature() {
        return celsius;
    }
}
