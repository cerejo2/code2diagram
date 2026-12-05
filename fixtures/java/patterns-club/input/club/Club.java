package club;

import java.util.ArrayList;
import java.util.List;

public class Club {
    private final List<Person> people = new ArrayList<>();
    private final Person president;

    public Club(Person president) {
        this.president = president;
    }

    public void join(Person person) {
        people.add(person);
    }

    public List<String> welcome() {
        List<String> lines = new ArrayList<>();
        for (Person p : people) {
            lines.add(p.greet());
        }
        return lines;
    }

    public String opening() {
        return president.greet();
    }
}
