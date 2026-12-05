package kitchen;

public final class Settings {
    private static final Settings DEFAULT = new Settings(180);
    private final int ovenCelsius;

    private Settings(int ovenCelsius) {
        this.ovenCelsius = ovenCelsius;
    }

    public static Settings defaults() {
        return DEFAULT;
    }

    public static Settings custom(int ovenCelsius) {
        return new Settings(ovenCelsius);
    }

    public int getOvenCelsius() {
        return ovenCelsius;
    }
}
