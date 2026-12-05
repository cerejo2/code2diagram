# Esquadro

Esquadro reads Java, C, Bash and SQL code and draws the diagrams you would draw by hand for a course or a code review: UML class diagrams, relational schemas, Chen ER, SQL Server database diagrams, call graphs and ISO 5807 flowcharts. Every arrow points to the line of code behind it, and the drawing stays editable: drag boxes, rename, hide, retype a link, add notes, export.

It runs entirely in the browser. The code you open is parsed on your machine and never sent anywhere.

**Try it:** https://cerejo2.github.io/esquadro-diagrams/

![Opening an example, picking the class diagram, switching to the hand-drawn theme and dragging a class](docs/media/demo.gif)

## What it draws

| Language | Diagrams                                                                     |
| -------- | ---------------------------------------------------------------------------- |
| Java     | UML classes (with design patterns), packages, dependencies                   |
| C        | Structs and abstract data types in UML, call graph, `#include` graph         |
| Bash     | ISO 5807 flowchart of the script or of one function, call graph, commands and files used |
| SQL      | Relational schema, SQL Server database diagram, Chen ER, crow's foot ER      |

Each notation follows the way it is taught: Visual Paradigm conventions for UML, the SQL Server Management Studio look for database diagrams, Chen with weak entities and total participation. There are four themes (Visual Paradigm, SQL Server, draw.io dark and a hand-drawn "Caderno" notebook) and every diagram can be exported as SVG, PNG, draw.io, PlantUML, Mermaid or JSON.

### UML class diagram (Java)

![UML class diagram of a small festival booking program](docs/media/uml-class.png)

### Design patterns (Java)

Ten patterns are detected from the structure of the code. The editor draws the seven that pass 90% precision (Decorator, Composite, Adapter, Bridge, Factory, Builder, Prototype) as UML collaborations, and each one lists the roles and the lines that justify it. They are off until you turn them on. See [docs/patterns.md](docs/patterns.md) for the rules and how they were measured.

![Class diagram with Decorator, Adapter and Factory drawn as dashed collaborations](docs/media/uml-patterns.png)

### Structs and ADTs (C)

![UML view of a C ring buffer, with an enum and a union](docs/media/c-structs.png)

### Call graph (C)

![Call graph of a dice statistics program](docs/media/call-graph.png)

### Flowchart (Bash)

![ISO 5807 flowchart of a backup script's main function](docs/media/flowchart.png)

### Relational schema (SQL)

![Relational schema of a shop, with foreign keys drawn from cell to cell](docs/media/relational.png)

### SQL Server database diagram

![The same shop as an SQL Server database diagram](docs/media/sql-server.png)

### Chen ER

![Chen ER diagram of a library](docs/media/chen.png)

### Crow's foot ER

![Crow's foot ER diagram of the shop, with column types](docs/media/crows-foot.png)

### Hand-drawn theme

![The festival class diagram in the Caderno theme](docs/media/caderno.png)

## Accuracy

The analyzers are scored against reference diagrams with `npm run bench`. Public cases are examples written for this project; private cases are course material (lab statements, teachers' diagrams, my own coursework) that stays out of the repository. Only the aggregate numbers are published, here and on the [accuracy page](https://cerejo2.github.io/esquadro-diagrams/#/precisao).

| Language | Cases (public + private) | Elements | Links (strict) | Links (relaxed) | Members |
| -------- | ------------------------ | -------- | -------------- | --------------- | ------- |
| Java     | 32 (21 + 11)             | 98.3%    | 84.4%          | 91.0%           | 90.4%   |
| C        | 38 (22 + 16)             | 100%     | 100%           | 100%            | 100%    |
| Bash     | 21 (18 + 3)              | 97.9%    | 98.9%          | 98.9%           | n/a     |
| SQL      | 49 (39 + 10)             | 100%     | 100%           | 100%            | 100%    |

F1 scores. "Strict" needs the right kind of link (association, aggregation, composition, dependency) in the right direction; "relaxed" treats association, aggregation and composition as one family.

Some of these numbers need context:

- **Java links (84.4% strict).** All the public cases score 100%. The gap comes from the course lab diagrams, which were drawn by hand and do not agree with each other on when a field is an aggregation or a composition. The analyzer follows one written rule (it creates the object: composition; it is given the object: aggregation) and the bench counts every disagreement.
- **C (100%).** The private C references were written by reading the code, not taken from a teacher's diagram, so this number says less than the SQL one.
- **Bash flowcharts.** A flowchart is scored by how many shapes of each kind it has (73.4%) and by the order of its function calls (66.7%). Every public case scores 100%; the course references, two hand-drawn flowcharts of one script, group commands into steps differently and pull both numbers down.
- **Design patterns.** 93.3% precision and 95.5% recall over all cases. On three rounds of new examples written after the rules and scored once, precision was 69%, 78% and 70%. That is closer to what to expect on code the rules have never seen.

## Privacy

Everything happens in your browser tab: parsing (tree-sitter compiled to WebAssembly) and layout run in a Web Worker, and the drawing is plain SVG. There is no server, no account and no analytics. The only network request about code is the one you ask for when you open a public GitHub repository by URL, which goes straight to GitHub. Recent projects are kept in your browser's IndexedDB, and you can forget them from the input screen.

## Run locally

Node 22 or later.

```sh
npm install
npm run dev
```

| Command              | What it does                                                   |
| -------------------- | -------------------------------------------------------------- |
| `npm test`           | Unit, fixture and layout tests (Vitest)                        |
| `npm run typecheck`  | TypeScript, no emit                                            |
| `npm run lint`       | oxlint                                                         |
| `npm run build`      | Production build into `dist/`                                  |
| `npm run e2e`        | Playwright: open an example, pick a diagram, drag, export      |
| `npm run bench`      | Score the analyzers against the fixtures, write `bench.json`   |

## Architecture

```
source files ─► analyzer (tree-sitter + rules) ─► DiagramModel ─► layout (ELK + polish + router) ─► scene ─► SVG / canvas / exports
```

- **Analyzers** (`src/analyzers/<lang>/`) turn code into one shared `DiagramModel`: nodes, edges and, for every one of them, the evidence (rule and `file:line`). Java, C and Bash go through tree-sitter; SQL has its own tolerant parser for the `CREATE TABLE`, `ALTER TABLE` and `CREATE VIEW` of MySQL, PostgreSQL, SQLite and T-SQL.
- **Layout** (`src/layout/`) asks ELK only for node positions, then does what a person does after the automatic pass: rows aligned, siblings the same width, parents centred over their children. Lines are routed by an orthogonal A* that pays for bends and crossings. Several candidate layouts are scored and you can step through them.
- **Render** (`src/render/`) builds a scene of primitives per notation and theme, drawn as SVG on screen and reused by every export.
- **App** (`src/app/`) is React 19 with the analysis in a Web Worker, undo and redo over the edits, and projects saved in IndexedDB.

Details and the reasons behind each choice are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the fixture format and scoring in [docs/fixtures.md](docs/fixtures.md).

## License

MIT
