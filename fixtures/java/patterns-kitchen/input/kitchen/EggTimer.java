package kitchen;

public class EggTimer implements Timer {
    @Override
    public void start(int minutes) {
        System.out.println("ring in " + minutes);
    }
}
