// Model → Mermaid text: classDiagram for UML, erDiagram for the relational
// notations, flowchart for everything else (Chen included: Mermaid has no
// Chen notation, so entities, diamonds and ovals are drawn as flowchart shapes).
import type { DiagramEdge, DiagramModel, DiagramNode, Member } from '../model/types';
import { aliases, isaGroups, isKey, liveEdges, shown, UML_KINDS, ER_KINDS, type TextExportInput } from './common';

/** Text inside a quoted Mermaid label. */
const lab = (s: string) =>
  s.replace(/"/g, '#quot;').replace(/</g, '#lt;').replace(/>/g, '#gt;').replace(/\r?\n/g, '<br>');

/** Class members: Mermaid reads `~` as generics, and a colon ends the member, so neither may appear. */
const member = (s: string) =>
  s
    .replace(/[<>]/g, '~')
    .replace(/[{}":;]/g, '')
    .replace(/\r?\n/g, ' ')
    .trim();

/** Mermaid's own member order: `+Type name`, `+name(Type p) Return`. */
const attribute = (m: Member) =>
  `${m.visibility ?? ''}${m.type ? `${m.type} ` : ''}${m.name}${m.initial !== undefined ? ` = ${m.initial}` : ''}`;
const operation = (m: Member) => {
  const params = (m.params ?? []).map((p) => (p.type ? `${p.type} ${p.name}`.trim() : p.name)).join(', ');
  const ret = !m.flags?.includes('ctor') && m.returns ? ` ${m.returns}` : '';
  return `${m.visibility ?? ''}${m.name}(${params})${ret}`;
};

export function toMermaid({ model, title, notes = [] }: TextExportInput): string {
  const head = title ? ['---', `title: ${JSON.stringify(title)}`, '---'] : [];
  if (UML_KINDS.has(model.kind)) return [...head, ...classDiagram(model, notes), ''].join('\n');
  if (ER_KINDS.has(model.kind)) return [...head, ...erDiagram(model), ''].join('\n');
  return [...head, ...flowchart(model, notes), ''].join('\n');
}

function classDiagram(model: DiagramModel, notes: NonNullable<TextExportInput['notes']>): string[] {
  const al = aliases(model);
  const out = ['classDiagram'];
  for (const n of model.nodes) {
    const a = al.get(n.id)!;
    out.push(`  class ${a}["${lab(shown(n))}"]`);
    const st =
      n.kind === 'interface'
        ? 'interface'
        : n.kind === 'abstract'
          ? 'abstract'
          : n.kind === 'enum' || n.kind === 'c-enum'
            ? 'enumeration'
            : n.kind === 'collaboration'
              ? 'collaboration'
              : n.stereotypes?.[0];
    if (st) out.push(`  <<${member(st)}>> ${a}`);
    for (const m of n.attributes ?? []) out.push(`  ${a} : ${member(attribute(m))}${suffix(m)}`);
    for (const m of n.operations ?? []) out.push(`  ${a} : ${member(operation(m))}${suffix(m)}`);
  }
  for (const e of liveEdges(model)) out.push(`  ${umlEdge(e, al)}`);
  notes.forEach((note) => {
    const target = note.links.find((l) => al.has(l));
    out.push(target ? `  note for ${al.get(target)} "${lab(note.text)}"` : `  note "${lab(note.text)}"`);
  });
  return out;
}

const suffix = (m: Member) => (m.flags?.includes('abstract') ? '*' : m.flags?.includes('static') ? '$' : '');

function umlEdge(e: DiagramEdge, al: Map<string, string>): string {
  const f = al.get(e.from.node)!;
  const t = al.get(e.to.node)!;
  const card = (role?: string, mult?: string) => {
    const s = [mult, role].filter(Boolean).join(' ');
    return s ? ` "${lab(s)}"` : '';
  };
  const label = e.label ? ` : ${member(e.label)}` : '';
  switch (e.kind) {
    case 'generalization':
      return `${t} <|-- ${f}`;
    case 'realization':
      return `${t} <|.. ${f}`;
    case 'composition':
    case 'aggregation': {
      const d = e.kind === 'composition' ? '*' : 'o';
      return `${f}${card(e.from.role, e.from.multiplicity)} ${d}--${card(e.to.role, e.to.multiplicity)} ${t}${label}`;
    }
    case 'dependency':
    case 'uses':
      return `${f} ..> ${t}${label}`;
    case 'nesting':
      return `${t} -- ${f} : nested`;
    case 'binding':
      return `${f} ..${card(e.to.role)} ${t}`;
    default: {
      const arrow = e.to.navigable ? '-->' : '--';
      return `${f}${card(e.from.role, e.from.multiplicity)} ${arrow}${card(e.to.role, e.to.multiplicity)} ${t}${label}`;
    }
  }
}

/** erDiagram entity names: letters, digits, underscores and hyphens. */
const entityName = (n: DiagramNode, i: number) => {
  const s = n.name.replace(/[^A-Za-z0-9_-]+/g, '_');
  return /^[A-Za-z]/.test(s) ? s : `t${i + 1}_${s}`;
};

const erType = (m: Member) => (m.type ?? 'col').replace(/\s+/g, '_').replace(/[^A-Za-z0-9_()[\]-]/g, '');
const erName = (m: Member) => m.name.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^(?=[^A-Za-z_])/, '_');

function erDiagram(model: DiagramModel): string[] {
  const names = new Map(model.nodes.map((n, i) => [n.id, entityName(n, i)]));
  // Two tables could clean up to the same name; keep them apart.
  const seen = new Map<string, number>();
  for (const [id, name] of names) {
    const k = (seen.get(name) ?? 0) + 1;
    seen.set(name, k);
    if (k > 1) names.set(id, `${name}_${k}`);
  }
  const out = ['erDiagram'];
  for (const n of model.nodes) {
    const name = names.get(n.id)!;
    out.push(`  ${name}["${lab(shown(n))}"] {`);
    for (const m of n.attributes ?? []) {
      const keys = [
        isKey(m) ? 'PK' : '',
        m.flags?.includes('fk') ? 'FK' : '',
        m.flags?.includes('unique') && !isKey(m) ? 'UK' : '',
      ]
        .filter(Boolean)
        .join(', ');
      out.push(`    ${erType(m)} ${erName(m)}${keys ? ` ${keys}` : ''}`);
    }
    out.push('  }');
  }
  for (const e of liveEdges(model)) {
    const many = (m?: string) => /\*|n|m/i.test(m ?? '');
    const opt = (m?: string) => (m ?? '1').startsWith('0');
    const left = many(e.to.multiplicity)
      ? opt(e.to.multiplicity)
        ? '}o'
        : '}|'
      : opt(e.to.multiplicity)
        ? '|o'
        : '||';
    const right = many(e.from.multiplicity)
      ? opt(e.from.multiplicity)
        ? 'o{'
        : '|{'
      : opt(e.from.multiplicity)
        ? 'o|'
        : '||';
    const label = e.from.column ?? 'fk';
    out.push(`  ${names.get(e.to.node)} ${left}--${right} ${names.get(e.from.node)} : "${lab(label)}"`);
  }
  return out;
}

function shape(n: DiagramNode, text: string): string {
  const t = `"${lab(text) || '#nbsp;'}"`;
  switch (n.kind) {
    case 'terminator':
      return `([${t}])`;
    case 'decision':
    case 'relationship':
      return `{${t}}`;
    case 'identifying-relationship':
      return `{{${t}}}`;
    case 'io':
      return `[/${t}/]`;
    case 'subroutine':
    case 'weak-entity':
      return `[[${t}]]`;
    case 'connector':
      return `((${t}))`;
    case 'source-file':
    case 'header-file':
    case 'script':
      return `[${t}]`;
    default:
      return `[${t}]`;
  }
}

function flowchart(model: DiagramModel, notes: NonNullable<TextExportInput['notes']>): string[] {
  const al = aliases(model);
  const out = [model.kind === 'bash.flowchart' ? 'flowchart TD' : 'flowchart TB'];
  const chen = model.kind === 'sql.chen';
  for (const n of model.nodes) {
    out.push(`  ${al.get(n.id)}${shape(n, shown(n))}`);
    if (n.kind === 'external') out.push(`  class ${al.get(n.id)} external`);
    if (chen)
      (n.attributes ?? []).forEach((m, i) => {
        const id = `${al.get(n.id)}a${i + 1}`;
        const text = isKey(m) ? `<u>${lab(m.name)}</u>` : lab(m.name);
        out.push(`  ${id}${m.flags?.includes('multivalued') ? `((("${text}")))` : `(["${text}"])`}`);
        out.push(`  ${al.get(n.id)} --- ${id}`);
      });
  }
  for (const e of liveEdges(model)) {
    const f = al.get(e.from.node)!;
    const t = al.get(e.to.node)!;
    if (e.kind === 'isa') continue;
    if (e.kind === 'participation') {
      const card = e.to.multiplicity ?? e.from.multiplicity;
      const link = e.from.total || e.to.total ? '===' : '---';
      out.push(`  ${f} ${link}${card ? `|"${lab(card)}"|` : ''} ${t}`);
      continue;
    }
    const arrow = e.kind === 'dependency' || e.kind === 'uses' || e.kind === 'source' ? '-.->' : '-->';
    out.push(`  ${f} ${arrow}${e.label ? `|"${lab(e.label)}"|` : ''} ${t}`);
  }
  let k = 0;
  for (const [parent, children] of isaGroups(model)) {
    const c = `isa${++k}`;
    out.push(`  ${c}(("o"))`, `  ${al.get(parent)} --- ${c}`);
    for (const child of children) out.push(`  ${c} --- ${al.get(child)}`);
  }
  notes.forEach((note, i) => {
    out.push(`  note${i + 1}>"${lab(note.text)}"]`);
    for (const l of note.links) if (al.has(l)) out.push(`  note${i + 1} -.- ${al.get(l)}`);
  });
  if (model.nodes.some((n) => n.kind === 'external')) out.push('  classDef external stroke-dasharray: 5 4');
  return out;
}
