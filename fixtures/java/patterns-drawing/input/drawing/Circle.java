package drawing;

public class Circle implements Shape {
    private int x;
    private int y;
    private final int radius;

    public Circle(int x, int y, int radius) {
        this.x = x;
        this.y = y;
        this.radius = radius;
    }

    @Override
    public double area() {
        return Math.PI * radius * radius;
    }

    @Override
    public void moveBy(int dx, int dy) {
        x += dx;
        y += dy;
    }
}
