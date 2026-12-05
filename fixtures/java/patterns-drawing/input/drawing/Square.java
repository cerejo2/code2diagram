package drawing;

public class Square implements Shape {
    private int left;
    private int top;
    private final int side;

    public Square(int left, int top, int side) {
        this.left = left;
        this.top = top;
        this.side = side;
    }

    @Override
    public double area() {
        return side * side;
    }

    @Override
    public void moveBy(int dx, int dy) {
        left += dx;
        top += dy;
    }
}
