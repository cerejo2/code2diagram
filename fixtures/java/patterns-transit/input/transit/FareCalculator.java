package transit;

public class FareCalculator {
    private final PricingRule rule;

    public FareCalculator(PricingRule rule) {
        this.rule = rule;
    }

    public long fare(int zones, int passengers) {
        return rule.priceCents(zones) * passengers;
    }
}
