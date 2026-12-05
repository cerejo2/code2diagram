package press;

import java.util.ArrayList;
import java.util.List;

public class Article {
    private final String title;
    private final String author;
    private final List<String> tags;

    private Article(Builder b) {
        this.title = b.title;
        this.author = b.author;
        this.tags = b.tags;
    }

    public static Builder builder(String title) {
        return new Builder(title);
    }

    public String getTitle() {
        return title;
    }

    public String getAuthor() {
        return author;
    }

    public List<String> getTags() {
        return tags;
    }

    public static final class Builder {
        private final String title;
        private String author = "staff";
        private final List<String> tags = new ArrayList<>();

        private Builder(String title) {
            this.title = title;
        }

        public Builder author(String author) {
            this.author = author;
            return this;
        }

        public Builder tag(String tag) {
            tags.add(tag);
            return this;
        }

        public Article build() {
            return new Article(this);
        }
    }
}
