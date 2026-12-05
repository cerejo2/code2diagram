package drawing;

import java.util.ArrayList;
import java.util.List;

public class Group implements Shape {
    private final List<Shape> parts = new ArrayList<>();

    public void add(Shape part) {
        parts.add(part);
    }

    @Override
    public double area() {
        double total = 0;
        for (Shape s : parts) {
            total += s.area();
        }
        return total;
    }

    @Override
    public void moveBy(int dx, int dy) {
        for (Shape s : parts) {
            s.moveBy(dx, dy);
        }
    }
}
