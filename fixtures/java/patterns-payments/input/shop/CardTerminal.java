package shop;

public class CardTerminal {
    public boolean swipe(String card, long amount) {
        return card != null && amount > 0;
    }
}
