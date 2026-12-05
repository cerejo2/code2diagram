# Architecture

Esquadro is a static web app. All analysis and layout run in the browser; there is no backend and no analytics.

## Pipeline

```
files (folder, zip, paste, GitHub)
  → detect language (extension, shebang)          src/analyzers/index.ts
  → analyzer → DiagramModel                       src/analyzers/<lang>/
  → layout candidates → score → best              src/layout/
  → scene (themes, notations) → SVG / React       src/render/, src/app/Canvas.tsx
  → editor, exports                               src/app/, src/export/
```

Analysis and layout run in a Web Worker (`src/worker/`), so the editor never freezes on a large project. The main thread never imports ELK.

## Contracts

`src/model/types.ts` is the model every stage shares (`DiagramModel`, nodes, edges, evidence, diagnostics). `src/analyzers/types.ts` is the analyzer interface: `detect(file)` returns 0..1 and `analyze(files, kind, opts)` never throws; problems become diagnostics (`safeAnalyze` in `src/analyzers/shared/model.ts` enforces this). Ids are stable across runs (`${kind}:${qualifiedName}`), because the editor stores positions by id. `src/model/kinds.ts` mirrors the string unions as runtime lists and fails to compile if they drift apart.

## Parsing: web-tree-sitter

Java, C and Bash are parsed with tree-sitter compiled to WebAssembly. SQL uses a hand-written DDL parser (T-SQL batches, `[names]`, `IDENTITY` and similar are handled poorly by generic SQL parsers).

Pinned versions, chosen in the Phase 0 spike:

| Package           | Version | Grammar ABI |
| ----------------- | ------- | ----------- |
| `web-tree-sitter` | 0.27.2  | runtime accepts ABI 13–15 |
| `tree-sitter-java` | 0.23.5 | 14 |
| `tree-sitter-c`    | 0.24.1 | 15 |
| `tree-sitter-bash` | 0.25.1 | 15 |

Why these: they are the latest releases, each grammar package ships its own prebuilt `.wasm`, and all three ABIs fall inside the runtime's supported range, so no grammar has to be rebuilt with the tree-sitter CLI. The old all-in-one `tree-sitter-wasms` package was rejected because it bundles 0.20-era grammars. Versions are pinned exactly because a grammar bump can change node names and break the analyzers silently; bump them together and rerun the spike test (`src/analyzers/shared/tree-sitter.test.ts`), which checks every grammar's ABI against the runtime.

The grammar packages declare the native `tree-sitter` binding as an optional peer, so npm does not build any native code.

### Loading in two environments

`src/analyzers/shared/tree-sitter.ts` caches one `Language` per grammar and hands out parsers. Where the `.wasm` bytes come from is plugged in once:

- `tree-sitter-browser.ts` imports each `.wasm` with Vite's `?url`. Each grammar becomes a hashed asset that is only fetched when a file of that language shows up (Java 415 kB, C 626 kB, Bash 1.36 MB before compression; 53, 75 and 186 kB gzipped).
- `tree-sitter-node.ts` reads the files from `node_modules`. Vitest loads it as a setup file; `scripts/bench.ts` imports it.

Keeping them apart stops `node:fs` from leaking into the browser bundle. (The files are named `-node`/`-browser` rather than `.node`/`.browser` because Node treats a `.node` specifier as a native addon.)

The production build silences one expected warning: Emscripten output in `web-tree-sitter` uses direct `eval`.

## Java analyzer

`src/analyzers/java/` turns tree-sitter output into the three Java diagrams in four passes:

- `collect.ts` walks every file once and records each type (class, interface, enum, record, nested types) with its fields, methods and supertypes. `ast.ts` holds the small helpers for reading type names, generic arguments and modifiers.
- `resolve.ts` maps a simple name to a project type by looking, in order, at type parameters, member types (own, enclosing and inherited), explicit imports, the same package and `import pkg.*`. Names that match several types become a warning instead of a guess, and JDK types never become nodes.
- `relations.ts` applies the field rules of PROMPT.md §7.1. Composition when the class creates the object (`new` or a copy it makes with `copy()`/`clone()`, in the declaration, a constructor or an initializer, or `add(new T(...))` anywhere); aggregation when it receives it (a constructor or setter parameter, or `add(p)`); association otherwise. Collections have multiplicity `0..*`. It also lists every type use (parameters, locals, `new`, static access, casts, patterns) for the dependency edges.
- `build.ts` builds `java.class`, `java.package` and `java.dependency`. Reciprocal plain associations merge into one edge, a class that only holds `main` is left out, and dependencies are hidden by default (`showDependencies`).

Attributes follow Visual Paradigm: `- name: Type = initial {readOnly}`. Final fields and record components are `{readOnly}`; only static fields with a plain literal show `= initial`.

These house conventions were chosen against the course references, which disagree with each other: `0..*` for collections and `{readOnly}` follow the references, and a stored copy counts as a composition.

Every node and edge carries evidence (the rule and `file:line`), so the UI can explain why an arrow exists. Ancestor lookups are iterative and cached, because a recursive walk overflowed the stack on a 3000-class inheritance chain.

`patterns.ts` finds ten design patterns in `java.class` with structural rules, each instance with its roles and evidence; the editor draws only those whose measured precision passes 90%, as UML collaborations placed after the classes. See `docs/patterns.md`.

Private cases may differ from their course references only where the drawing follows another convention than §7.1. The accepted differences sit next to each private case in `known.yaml`, outside the repository.

## C analyzer

`src/analyzers/c/` reads every file once (`collect.ts`) and builds three diagrams:

- `c.struct`: structs, unions and enums as boxes. A function belongs to an abstract data type when its first parameter is `T*` or it returns `T*` and its name starts with the type name; static functions are private. `resolve.ts` follows typedef chains so `Tray *`, `NodePtr` and `struct node *` reach the same type.
- `c.callgraph`: one node per defined function, `call` edges labelled with the number of call sites, library functions as hidden externals grouped by library. Calls through a field, a parameter or an expression get no edge and an info diagnostic. A name defined in two files becomes `f (file.c)`, and an ambiguous call gives a warning instead of a guess.
- `c.include`: one edge per `#include "x.h"`, resolved from the including file's folder first, and a warning for every include cycle.

Every `#if` branch is analysed and macros are not expanded; an info diagnostic says so.

## Bash analyzer

`src/analyzers/bash/` builds a call graph (functions, one `script` node per file for its top-level code, `source` and `trap` edges), a dependency diagram (external commands and the files a script reads or writes) and a flowchart with ISO 5807 shapes. The flowchart merges runs of plain commands into one process block of at most three lines, turns `if`, `case`, loops and `&&`/`||` into decisions, and writes decisions as questions (`labels.ts`) in Portuguese or English. A call to a project function is a subroutine, never expanded inline; when that function always ends the script, a terminator follows it (`Erro (exit 2)`, with the status when all its `exit`s agree).

## SQL analyzer

`src/analyzers/sql/` does not use tree-sitter: generic SQL grammars handle T-SQL batches, `[names]` and `IDENTITY` poorly. A hand-written tokenizer and a tolerant recursive-descent parser read `CREATE TABLE`, `ALTER TABLE ... ADD` and `CREATE VIEW` in T-SQL, MySQL, PostgreSQL and SQLite, and skip everything else up to the next `;` or `GO`. `resolve.ts` links each foreign key to its table and columns. `build.ts` draws the relational, SSMS and crow's foot diagrams; `chen.ts` undoes the ER-to-relational mapping taught in FBD (weak entities from a PK that contains an FK, M:N relationships from tables whose PK is two FKs). A table that holds only an FK and one value, with both in its PK and nothing pointing at it (`TELEFONE(func, numero)`), folds back into a multivalued attribute of its owner, as FBD maps it.

## Layout

ELK places, we route. `src/layout/elk.ts` asks elkjs (layered, or stress for SQL Server tables) only for node positions; its edge routes are thrown away, because the polish step moves nodes afterwards and the lines must match the final positions.

1. **Placement.** Several strategies per diagram kind (`candidates.ts`): layered DOWN with Brandes-Köpf, network simplex, model order and linear segments; RIGHT variants for dependency and table diagrams; a stress layout for SQL Server and crow's foot, whose rows are then aligned and pushed apart. Connected components are laid out apart and packed (`polish.ts`) at the row width whose bounding box is closest to 16:10.
2. **Polish** (`polish.ts`), what a person does after the automatic pass: rows aligned at the top, siblings of one parent given the same width when they are within 1.4×, parents centred over their children (bottom-up, then a top-down pass that slides lone children under their parent), everything snapped to an 8 px grid.
3. **Routing** (`router.ts`, `routing.ts`). An orthogonal A* over a sparse grid built from box edges plus a margin and the channel midpoints between boxes; the state is (point, direction), so bends cost. Committed lines make later lines pay for running along them (overlap) or across them (crossing). Lines of one group (flowchart lines into the same node, the arms of a case) are the exception: running along each other is cheaper than open paper, so they merge. Two passes: the second spreads the ports of lines that share a side, and lines up an end that is alone on its side with the far end, so a spread port does not turn a straight line into an S. Generalizations and realizations to one parent share a trunk (one bar, one hollow triangle), built before the other lines.
4. **Labels** are placed against everything already drawn (boxes, lines, other labels) at growing distances from their end, then by walking the whole line; an overlapping label disqualifies a candidate.
5. **Score** (`score.ts`): 100 minus penalties for crossings, bends per edge, length, unaligned rows, aspect ratio, asymmetry, unbalanced sides and lines through boxes. The candidates are deduplicated by node positions and returned best first; the page lets you step through them.

Diagram kinds with conventions of their own have their own layouts:

- **Flowchart** (`flowchart.ts`): rows by longest path, one main column. At a two-way decision one branch continues down: either "sim" (strict variant) or the longer branch (default), so a chain of guard clauses ("if error, show it, exit") lies flat to the right instead of walking the main path off one column per check. A loop's exit continues below the whole body and its line goes round the body on the right, as on paper; loops return on the left. A case of three or more arms is a comb: one stem, a bar, one drop per arm, with each arm's label next to the arm.
- **Relational** (`relational.ts`): tables stacked as rows of cells, foreign keys drawn as lines from the FK cell into the PK cell through corridors between the rows, shorter spans inside, ordered to minimise crossings.
- **Chen** (`chen.ts`): ELK places the boxes inflated by their attribute fans; lines are straight from border to border; ISA is a trunk with a circle.

Everything is deterministic: same input, same layout (`elk.randomSeed` 1, stable sort keys). `src/layout/__tests__/invariants.test.ts` runs every public fixture through every kind and checks no overlapping boxes, everything on the grid, children below parents, no line through a box and no overlapping labels in the best layout.

## Render

`src/render/` turns a layout into a **scene**: flat lists of primitives (rect, ellipse, poly, path, text) per node and per edge, with each edge's lines, heads and labels kept apart. The SVG export (`svg.ts`) and the React canvas read the same primitives through `primAttrs`, so what is exported is what is on screen. Notations live in `notations/nodes.ts` and `notations/edges.ts`; themes (`themes.ts`: Visual Paradigm, SQL Server, draw.io dark, Caderno) are only colours, type and strokes. Text is measured with per-character widths, not the DOM, so layout runs in Node, in a worker and in tests alike. Caderno passes the primitives through rough.js with a seed hashed from each id (FNV-1a), so the hand-drawn wobble never changes between renders.

## Input

`src/io/collect.ts` turns a folder (drag and drop or `webkitdirectory`), a zip (fflate), pasted text or a public GitHub repository (the REST tree API, then raw files, with an AbortController and limits of 500 files and 5 MB) into `SourceFile[]`. It skips `node_modules`, build folders, binaries and files over 2 MB, and reports each skipped file with its reason, which the Choose screen lists.

## Worker

`src/worker/protocol.ts` has three requests, all plain data: `load` (store a project's files, grouped by detected language), `analyze` (one language and one diagram kind) and `layout` (all candidates for one model, theme and locale). `client.ts` matches replies to requests by id. Each analyzer only sees the files of its own language, so a Java project with a `build.sh` does not feed the shell script to the Java parser.

## App shell and routes

`src/app/router.ts` keeps the state in the hash, so GitHub Pages never has to rewrite URLs and every view can be linked: `#/` landing, `#/app` input, `#/exemplo/<lang>/<name>[/<kind>[/<theme>]]` for the public examples, `#/projeto/<id>[/<kind>[/<theme>]]` for the visitor's own code, `#/precisao` and `#/sobre`. The Phase 2 form (`#/java/festival/class/caderno`) still opens. `useAsync(key, run)` runs a request when its key changes and keeps the last value while the next one loads, so a theme change never flashes an empty canvas.

## State, edits and persistence

The model from the analyzer is never changed. What the visitor does is kept apart as `Edits` (`src/app/state/edits.ts`): node positions, hidden elements, renamed nodes, edge kinds, roles and multiplicities, notes, analysis filters, the chosen candidate and the theme. `applyEdits(model, edits)` produces the model that is drawn. Undo and redo are a list of past and future `Edits` snapshots. That keeps both cheap: a snapshot is a small object, and re-analysis or a new layout never loses a rename.

`src/app/state/persist.ts` saves with idb-keyval: the six most recent projects (files included, so a reload works offline) and the edits per project and diagram kind, written 300 ms after the last change. Nothing leaves the browser.

## Editor

`Editor.tsx` loads the project and its saved edits, then renders the body keyed by project and kind, so switching diagrams starts from clean local state. `Viewport.tsx` owns the camera (`{x, y, k}` shown through the SVG `viewBox`; `null` means fit, and the first pan or drag pins it). Pan starts only after the pointer moves 4 px, so a click on a line still selects it; lines get a 16 px invisible hit stroke with `vector-effect: non-scaling-stroke`, so they stay easy to pick at any zoom. While a box is dragged, `snapBox` (`editor/guides.ts`) snaps it within 6 px to another box's edges or centre and otherwise to the 8 px grid, and `rerouteLayout` re-routes only the lines on the main thread; the full layout stays in the worker. Arrow keys move the selected box, so dragging has a keyboard alternative. The inspector edits the selection, the table view lists the same model, and the source dialog shows the lines behind each piece of evidence.

## Motion

`motion.ts` uses the Web Animations API: boxes stamped row by row, each line inked from source to target through a mask (so dashed lines keep their dashes), heads and labels when the line arrives, and FLIP when a theme or a candidate moves the boxes. The canvas only animates when its `arrival` token changes, so editing never replays the entrance. `prefers-reduced-motion` shows the final drawing at once.

## Landing

The hero runs the real engine on a public example; nothing in it is a picture. `landing/excerpt.ts` builds the code pane from the `file:line` of each drawn node and its fields, in reading order, with gaps marked. `landing/heroMotion.ts` sweeps the set square down the code, lights each name as the scan line passes it, and flies the element names along an arc to their boxes (screen rectangles converted to SVG units through the CTM). The boxes are stamped and the lines inked when their names land. The language chips switch examples with a FLIP of the names in reading order. The choreography waits for `document.fonts.ready`, so the flights start from the final text positions. The gallery and the evidence band load only when they scroll into view.

## Exports

`src/export/` turns what is on screen into six formats; the dialog (`editor/ExportDialog.tsx`) imports it lazily, previews the text formats, downloads or copies to the clipboard, and remembers the last choice.

- **SVG** is `sceneToSvg`, the same primitives as the canvas, with the web fonts it uses embedded as data URLs in a `<style>` so the file looks the same on a machine without them. Optional transparent background.
- **PNG** draws that SVG on a canvas at 1×, 2× or 4×, capped at 16 384 px a side and 120 M pixels (browsers refuse larger canvases), and says so when it had to scale down.
- **draw.io** is uncompressed mxGraph XML built from the layout and the scene, not from the SVG, so it can be edited there: classes and tables are swimlane containers with one text cell per member, ER ends use draw.io's own `ERzeroToMany`/`ERmandOne` markers, Chen uses its rhombus and (double) ellipse shapes, flowcharts its terminator, decision and process shapes. Line routes keep their waypoints; labels are child cells of the line. Checked by opening the files in app.diagrams.net.
- **PlantUML** and **Mermaid** are generated from the model: class diagrams with members and UML arrows, ER with keys and crow's-foot ends, Chen with `@startchen`, the graph kinds as flowcharts. Every public fixture's Mermaid is parsed by Mermaid itself in a test (jsdom), and the end-to-end test renders one with the real library.
- **JSON** (`.esquadro.json`) holds the analysed model, the edits and the box positions, with a format name and version; it holds no source code. Opening one in the input screen reopens the diagram as it was; with no code behind it, the filters that would need a new analysis are hidden.

## Languages

The interface strings are in `src/i18n/` (Portuguese and English; the English dictionary is typed by the Portuguese one, so a missing key does not compile). Analyzers always write their evidence notes and diagnostics in English, the language of the code; `localizeModel` (`src/analyzers/shared/localize.ts`) translates them to Portuguese inside `safeAnalyze` when the locale is `pt`, with a table of patterns. A test runs every public fixture and fails on any note the table does not cover, so a new analyzer message cannot ship untranslated. Percentages go through `Intl.NumberFormat` (92,3% in Portuguese, 92.3% in English).

## Performance

The budget is a 200-file Java project analysed and drawn in under 3 s (`e2e/performance.spec.ts` measures it in the production build, from picking the files to the class diagram on screen: about 2.3 s on a laptop). Three things keep it there:

- **Large diagrams are shown one group at a time** (`src/model/limit.ts`). Above 60 elements, the editor and the thumbnails draw one package (Java), file (C, Bash) or schema (SQL), the largest by default, with a notice and a picker. The chosen group is part of the edits, so undo, saving and the JSON export keep it. A group that is itself over 60 keeps its 60 most connected elements. The limit is above every real course project in the fixtures (the largest has 48), so none of them changes. The synthetic project (`src/bench/synthetic.ts`) has 380 classes; drawn whole it took over two minutes, mostly in routing, and could not be read anyway.
- **The router only works where A\* goes.** The grid has O(boxes²) points; deciding up front which ones are inside a box cost boxes × points per line. Now a point is checked against a bucket index of the boxes when the search first reaches it, the search arrays are reused between lines and reset by a generation stamp, and committed lines are indexed by coordinate (an exact-y map for overlaps, a sorted array for crossings). A lone node skips ELK. Every candidate layout of all 274 fixture diagrams is byte-identical before and after (checked by dumping them), and laying them all out went from 46 s to 27 s.
- **The first download is small.** The landing page is in the first bundle; the other screens are `React.lazy` chunks, fflate loads only when a zip arrives, the exporters only when the export dialog opens, and each tree-sitter grammar (`.wasm`) only when a file of its language is analysed. The worker, with ELK, starts on first use. First load: about 112 kB of JavaScript gzipped, most of it React.



Syntax errors are found with an iterative walk (`syntaxDiagnostics`), because a stack overflow that unwinds through web-tree-sitter's WASM frames leaves the parser unusable for the next file.

## Tooling

- **TypeScript 7** (the native compiler), `strict` plus `noUncheckedIndexedAccess`. One `tsconfig.json` covers `src/` and `scripts/`, so `npx tsc --noEmit` checks everything.
- **oxlint** instead of ESLint. typescript-eslint does not support TypeScript 7 yet, and oxlint covers the React, hooks, import, Vitest and TypeScript rules we need while running in milliseconds. `npm run lint` fails on warnings.
- **Prettier** for formatting, **Vitest** for tests (Node environment), **tsx** for scripts.
- **Playwright** for the end-to-end tests: `e2e/performance.spec.ts` (the 3 s budget) and `e2e/flow.spec.ts` (open an example, drag a box, check undo, every export, reopen the JSON, switch language), against the production build in `vite preview`. CI runs them after the build.

## Fixtures and the bench

See `docs/fixtures.md`. `src/bench/compare.ts` scores a model against an `expected.yaml`; `src/bench/fixtures.ts` loads cases from `fixtures/` (public, original) and `fixtures-private/` (course material, local only, skipped in CI); `scripts/bench.ts` prints the tables and writes `public/bench.json` with aggregate numbers only.

## Hosting

GitHub Pages at `https://cerejo2.github.io/esquadro-diagrams/`, deployed by `.github/workflows/deploy.yml` on every push to `main`; `ci.yml` runs lint, format check, typecheck, tests, build and the end-to-end test. Vite's `base` is `/esquadro-diagrams/` in production builds and in `vite preview` (so the preview serves the build exactly as Pages does) and `/` in the dev server. The app uses hash routes so Pages never has to rewrite URLs.

Input files are decoded by BOM (`src/io/decode.ts`): UTF-8, UTF-8 with BOM, and UTF-16 LE/BE, because SQL Server Management Studio saves scripts as UTF-16. Files with NUL bytes and no BOM are treated as binary and skipped.
