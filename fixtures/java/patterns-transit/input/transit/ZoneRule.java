package transit;

public class ZoneRule implements PricingRule {
    @Override
    public long priceCents(int zones) {
        return 100 + 50L * zones;
    }
}
