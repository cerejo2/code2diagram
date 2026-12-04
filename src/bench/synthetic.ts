// A synthetic Java project for the performance budget (PROMPT §10: 200 files
// analysed and drawn in under 3 s). It looks like a mid-sized course project:
// 20 packages, shallow hierarchies, interfaces, collections, nested types and
// calls between neighbouring classes. Deterministic, so timings are comparable.
import type { SourceFile } from '../model/types';

export function syntheticJavaProject(n = 200): SourceFile[] {
  const files: SourceFile[] = [];
  const pkgOf = (i: number) => `app.m${i % 20}`;
  for (let i = 0; i < n; i++) {
    const pkg = pkgOf(i);
    const name = `C${i}`;
    // Every 10th type is an interface; others extend a class up to 2 steps up.
    if (i % 10 === 0) {
      files.push({
        path: `app/m${i % 20}/${name}.java`,
        content: [
          `package ${pkg};`,
          `public interface ${name} {`,
          `  int size();`,
          `  default boolean isEmpty() { return size() == 0; }`,
          '}',
        ].join('\n'),
      });
      continue;
    }
    const base = i % 10 >= 3 && i % 3 === 0 ? i - (i % 10) + 1 : undefined;
    const iface = i - (i % 10);
    const peer = (i * 7 + 3) % n;
    const peerName = peer % 10 === 0 ? `C${peer + 1}` : `C${peer}`;
    const peerPkg = pkgOf(peer % 10 === 0 ? peer + 1 : peer);
    const lines = [
      `package ${pkg};`,
      'import java.util.*;',
      `import ${pkgOf(iface)}.C${iface};`,
      `import ${peerPkg}.${peerName};`,
      ...(base !== undefined ? [`import ${pkgOf(base)}.C${base};`] : []),
      `public class ${name}${base !== undefined ? ` extends C${base}` : ''} implements C${iface} {`,
      `  private final List<${peerName}> items = new ArrayList<>();`,
      `  private final Map<String, Integer> counts = new HashMap<>();`,
      `  private Detail detail = new Detail();`,
      `  protected String label;`,
      `  public ${name}(String label) { this.label = label; }`,
      `  public void add(${peerName} x) { items.add(x); counts.merge(label, 1, Integer::sum); }`,
      `  public int size() { return items.size(); }`,
      `  public ${peerName} first() { return items.isEmpty() ? null : items.get(0); }`,
      `  public String getLabel() { return label; }`,
      `  public void setLabel(String label) { this.label = label; }`,
      `  public int total() {`,
      `    int t = 0;`,
      `    for (${peerName} x : items) { t += x.size(); }`,
      `    return t + detail.weight;`,
      `  }`,
      `  static class Detail { int weight; }`,
      '}',
    ];
    files.push({ path: `app/m${i % 20}/${name}.java`, content: lines.join('\n') });
  }
  return files;
}
