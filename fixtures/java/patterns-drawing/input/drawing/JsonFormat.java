package drawing;

public class JsonFormat implements ExportFormat {
    @Override
    public String write(Shape shape) {
        return "{\"area\": " + shape.area() + "}";
    }
}
