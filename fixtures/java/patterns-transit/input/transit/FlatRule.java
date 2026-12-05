package transit;

public class FlatRule implements PricingRule {
    @Override
    public long priceCents(int zones) {
        return 150;
    }
}
