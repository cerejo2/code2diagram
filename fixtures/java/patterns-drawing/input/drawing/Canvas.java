package drawing;

public class Canvas {
    private final Shape background;
    private final int width;
    private final int height;

    public Canvas(Shape background, int width, int height) {
        this.background = background;
        this.width = width;
        this.height = height;
    }

    public double coverage() {
        return background.area() / (width * height);
    }
}
