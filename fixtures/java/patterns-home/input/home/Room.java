package home;

import java.util.ArrayList;
import java.util.List;

public class Room {
    private final String name;
    private final List<Device> devices = new ArrayList<>();

    public Room(String name) {
        this.name = name;
    }

    public void addDevice(Device device) {
        devices.add(device);
    }

    public void leave() {
        for (Device d : devices) {
            d.switchOff();
        }
    }

    public String getName() {
        return name;
    }
}
