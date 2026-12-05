package kitchen;

public class ScaleAdapter implements WeightSensor {
    private final UsbScale scale;

    public ScaleAdapter(UsbScale scale) {
        this.scale = scale;
    }

    @Override
    public int grams() {
        return (int) Math.round(scale.readOunces() * 28.35);
    }
}
