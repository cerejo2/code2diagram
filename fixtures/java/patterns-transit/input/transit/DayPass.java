package transit;

public class DayPass implements Ticket {
    @Override
    public long price() {
        return 600;
    }
}
