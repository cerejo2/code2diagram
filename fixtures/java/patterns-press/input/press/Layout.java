package press;

import java.util.ArrayList;
import java.util.List;

public abstract class Layout implements Cloneable {
    protected List<String> blocks = new ArrayList<>();

    public void addBlock(String block) {
        blocks.add(block);
    }

    public abstract int columns();

    @Override
    public Layout clone() {
        try {
            Layout copy = (Layout) super.clone();
            copy.blocks = new ArrayList<>(blocks);
            return copy;
        } catch (CloneNotSupportedException e) {
            throw new AssertionError(e);
        }
    }
}
