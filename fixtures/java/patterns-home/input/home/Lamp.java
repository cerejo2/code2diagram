package home;

public class Lamp implements Device {
    private final String room;
    private boolean lit;

    public Lamp(String room) {
        this.room = room;
    }

    @Override
    public void switchOff() {
        lit = false;
    }

    @Override
    public String label() {
        return "lamp in " + room + (lit ? " (on)" : "");
    }
}
