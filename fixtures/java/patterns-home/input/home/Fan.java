package home;

public class Fan implements Device {
    private int speed;

    @Override
    public void switchOff() {
        speed = 0;
    }

    @Override
    public String label() {
        return "fan at " + speed;
    }
}
