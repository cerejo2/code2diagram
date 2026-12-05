package transit;

public class TicketMachine {
    public Ticket issue(String kind) {
        if ("day".equals(kind)) {
            return new DayPass();
        }
        return new SingleTicket();
    }
}
