package drawing;

public class SvgFormat implements ExportFormat {
    @Override
    public String write(Shape shape) {
        return "<svg><!-- area " + shape.area() + " --></svg>";
    }
}
