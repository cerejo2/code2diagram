# Design patterns

The Java analyzer looks for ten design patterns in `java.class` diagrams and the editor can draw them as UML collaborations: a dashed ellipse with the pattern's name, linked to the classes that play its main roles by dashed lines with the role next to the class. They are off by default; the filter "Design patterns (N)" turns them on, and N counts the patterns the editor would draw.

## What is detected

Every rule is structural and explainable: each instance carries evidence (`file:line`) the inspector lists under "Why". Roles in **bold** are the key role: two instances are the same instance when this class is the same.

| Pattern   | Roles                                                                             | The rule, in one line                                                                                                                                                                       |
| --------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decorator | **decorator**, component, concreteComponent, concreteDecorator                    | A C that holds one C, received from a parameter, and delegates to it (itself or, when abstract, in its subclasses).                                                                          |
| Composite | **composite**, component, leaf                                                    | A C that holds a collection of C and forwards calls to the children.                                                                                                                        |
| Adapter   | **adapter**, target, adaptee                                                      | Object adapter: a C (named …Adapter or …Wrapper, or delegating) given an unrelated object from outside and calling it. Class adapter: extends a concrete class, implements C, calls inherited methods. |
| Bridge    | **implementor**, concreteImplementor, abstraction, refinedAbstraction             | An abstract class with subclasses (or a subtype of another project abstraction) holding a stateless abstraction with two or more implementations, given from a parameter.                    |
| Strategy  | **context**, strategy, concreteStrategy                                           | As Bridge, but the holder is a plain class, and the strategy can be swapped (reassigned after construction, or all implementations stateless).                                              |
| Observer  | **subject**, observer, concreteObserver                                           | A list of an abstraction, a method that adds to it, and a loop that calls every element after a state change (or the element type is named …Listener, …Observer…).                         |
| Factory   | **factory**, product, concreteProduct, concreteFactory                            | Simple factory: returns P and creates two or more subtypes of P. Factory Method: an abstract creator method returning P, overridden by subclasses that create subtypes of P.                |
| Builder   | **builder**, concreteBuilder, director, product                                   | Fluent: two or more methods `return this` and a build method. GoF: an abstraction with two or more builders, a getter for the product, a director calling three or more steps.             |
| Singleton | **singleton**                                                                     | Private constructors, a static field of its own type, a static getter returning it.                                                                                                         |
| Prototype | **prototype**, concretePrototype, registry                                        | A copy method returning its own type, overridden by two or more subtypes or looked up from a registry (a `Map` whose lookups copy).                                                          |

Only the roles that are not "concrete" members of a family are drawn as lines (no `concrete*`, `leaf` or `refinedAbstraction`); the inspector lists every role.

## Which patterns are shown

`src/model/patterns.ts` holds one `enabled` flag per pattern: the editor draws a pattern only when its precision over all fixtures, public and private, is at least 90% (`PATTERN_THRESHOLD`). `npm run bench` prints the per-pattern table and warns when a flag disagrees with the threshold. Observer, Strategy and Singleton are detected (and scored) but hidden: in the held-out rounds they also fired on ordinary classes (a pantry that keeps a list of callbacks, a recipe given its steps from outside, a static settings holder).

## How the numbers were measured

The rules were written against the course labs (private fixtures), where they reach 100%, which says little. To measure them honestly, three rounds of new public examples (`fixtures/java/patterns-*`) were written after the rules and scored once, before any change:

| Round | Fixtures                                       | Precision | Recall |
| ----- | ---------------------------------------------- | --------- | ------ |
| 1     | home, drawing, payments, press, club           | 69%       | 92%    |
| 2     | transit, editor                                | 78%       | 78%    |
| 3     | kitchen                                        | 70%       | 88%    |

The rules were tuned after rounds 1 and 2. Round 3 was left as it was: its misses are listed in `KNOWN_PATTERN_MISSES` (`src/analyzers/java/__tests__/fixtures.test.ts`), and a test checks that every one of them is a pattern the editor does not show. The held-out rounds are the number to expect on code the rules have not seen; the accuracy page shows both.

## Drawing

`withPatterns(model, locale)` adds a `collaboration` node per shown instance and a `binding` edge per drawn role. The layout places classes first and the ellipses after them (`src/layout/collaborations.ts`): each goes to the free spot nearest its classes, with a cost for a role line that cuts through another class or crosses a relationship line, only to the right of or below the drawing's corner, so the classes never move. The layouts are ranked by their classes alone, routed without the ellipses, so the editor keeps the same layout when patterns are turned on; a test checks both on every public fixture. A pattern whose classes are all hidden is not drawn. The exports keep them: draw.io as a dashed ellipse, PlantUML as a dashed use-case oval (`allowmixing`), Mermaid as a class with the `«collaboration»` stereotype and dashed links.
