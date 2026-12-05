package kitchen;

public class DishFactory {
    public static Dish of(String kind, int size) {
        switch (kind) {
            case "soup":
                return new Soup("tomato", size);
            case "salad":
                return new Salad(size);
            default:
                throw new IllegalArgumentException(kind);
        }
    }
}
