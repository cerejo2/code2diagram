// A plain-language description of a diagram, from rules over the model (no
// model of language involved): size, hierarchies, the busiest element and the
// loose ones. Read by screen readers and handy to paste into a report.
import { translate, type Locale } from '../i18n';
import type { DiagramModel, DiagramNode } from '../model/types';

const nameOf = (n: DiagramNode) => n.label ?? n.name;

function list(names: string[], locale: Locale, max = 6): string {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  const and = locale === 'pt' ? ' e ' : ' and ';
  if (rest > 0) return `${shown.join(', ')}${and}${rest} ${locale === 'pt' ? 'outros' : 'more'}`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')}${and}${shown[shown.length - 1]}` : (shown[0] ?? '');
}

export function describe(model: DiagramModel, locale: Locale): string[] {
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(locale, k, v);
  // Design patterns are told apart at the end: they are not elements of the code.
  const collabs = model.nodes.filter((n) => n.kind === 'collaboration');
  const nodes = model.nodes.filter((n) => n.kind !== 'collaboration');
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = model.edges.filter((e) => byId.has(e.from.node) && byId.has(e.to.node));
  const out = [
    t('desc.summary', {
      kind: t(`kind.${model.kind}` as Parameters<typeof translate>[1]),
      nodes: nodes.length,
      edges: edges.length,
    }),
  ];
  if (collabs.length) {
    const playing = (c: DiagramNode) =>
      model.edges
        .filter((e) => e.kind === 'binding' && e.from.node === c.id && byId.has(e.to.node))
        .map((e) => nameOf(byId.get(e.to.node)!));
    out.push(
      t('desc.patterns', {
        list: list(
          collabs.map((c) => `${c.name} (${playing(c).join(', ')})`),
          locale,
          10,
        ),
      }),
    );
  }
  if (!nodes.length) return out;
  if (!edges.length) {
    out.push(t('desc.none'));
    return out;
  }

  // Generalizations and specializations, parent first.
  const children = new Map<string, string[]>();
  for (const e of edges)
    if (e.kind === 'generalization' || e.kind === 'realization' || e.kind === 'isa') {
      const kids = children.get(e.to.node) ?? [];
      kids.push(e.from.node);
      children.set(e.to.node, kids);
    }
  for (const [parent, kids] of children)
    if (kids.length > 1)
      out.push(
        t('desc.hierarchy', {
          parent: nameOf(byId.get(parent)!),
          n: kids.length,
          children: list(
            kids.map((k) => nameOf(byId.get(k)!)),
            locale,
          ),
        }),
      );

  const degree = new Map<string, number>();
  for (const e of edges) {
    if (e.from.node === e.to.node) continue;
    degree.set(e.from.node, (degree.get(e.from.node) ?? 0) + 1);
    degree.set(e.to.node, (degree.get(e.to.node) ?? 0) + 1);
  }
  const [top, max] = [...degree].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (top && max && max >= 3) out.push(t('desc.mostLinked', { name: nameOf(byId.get(top)!), n: max }));

  const isolated = nodes.filter((n) => !degree.has(n.id)).map(nameOf);
  if (isolated.length) out.push(t('desc.isolated', { names: list(isolated, locale) }));
  return out;
}
