package drawing;

public class Exporter {
    private ExportFormat format;

    public Exporter(ExportFormat format) {
        this.format = format;
    }

    public void setFormat(ExportFormat format) {
        this.format = format;
    }

    public String export(Shape shape) {
        return format.write(shape);
    }
}
