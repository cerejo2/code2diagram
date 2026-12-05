package home;

import java.time.LocalTime;

public class HomeClock {
    private static HomeClock instance;
    private int offsetMinutes;

    private HomeClock() {
    }

    public static synchronized HomeClock getInstance() {
        if (instance == null) {
            instance = new HomeClock();
        }
        return instance;
    }

    public LocalTime now() {
        return LocalTime.now().plusMinutes(offsetMinutes);
    }

    public void adjust(int minutes) {
        offsetMinutes += minutes;
    }
}
