package home;

public class WallDisplay implements TemperatureListener {
    private String text = "";

    @Override
    public void onChange(double celsius) {
        text = String.format("%.1f °C", celsius);
    }

    public String getText() {
        return text;
    }
}
