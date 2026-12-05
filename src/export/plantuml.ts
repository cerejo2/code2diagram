// Model → PlantUML text. Class diagrams, ER (information engineering) and
// Chen (@startchen) map onto PlantUML's own notations; graphs and flowcharts
// use deployment elements with arrows, the closest PlantUML has to free shapes.
import { formatAttribute, formatOperation } from '../model/format';
import type { DiagramEdge, DiagramModel, DiagramNode, Member } from '../model/types';
import {
  aliases,
  isaGroups,
  isIdent,
  isKey,
  liveEdges,
  shown,
  UML_KINDS,
  ER_KINDS,
  type TextExportInput,
} from './common';

const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, "'").replace(/\r?\n/g, '\\n')}"`;
/** One line of free text inside a class body: no newlines, no closing brace at the start. */
const line = (s: string) => s.replace(/\r?\n/g, ' ').replace(/^}/, '\\}');

export function toPlantUml({ model, title, notes = [] }: TextExportInput): string {
  if (model.kind === 'sql.chen') return chen(model, title);
  const al = aliases(model);
  const out: string[] = ['@startuml'];
  if (title) out.push(`title ${line(title)}`);
  if (UML_KINDS.has(model.kind)) {
    out.push('hide empty members', 'skinparam classAttributeIconSize 0');
    // Design patterns are UML collaborations: PlantUML draws them as use-case ovals in a class diagram.
    if (model.nodes.some((n) => n.kind === 'collaboration'))
      out.push('allowmixing', 'skinparam usecaseBorderStyle<<pattern>> dashed', 'hide <<pattern>> stereotype');
    for (const n of model.nodes) out.push(...classifier(n, al.get(n.id)!));
    for (const e of liveEdges(model)) out.push(umlEdge(e, al));
  } else if (ER_KINDS.has(model.kind)) {
    out.push('hide circle', 'skinparam linetype ortho');
    for (const n of model.nodes) out.push(...table(n, al.get(n.id)!));
    for (const e of liveEdges(model)) out.push(erEdge(e, al));
  } else if (model.kind === 'java.package') {
    for (const n of model.nodes) out.push(`package ${q(shown(n))} as ${al.get(n.id)} {`, '}');
    for (const e of liveEdges(model)) out.push(`${al.get(e.from.node)} ..> ${al.get(e.to.node)}`);
  } else {
    for (const n of model.nodes) out.push(element(n, al.get(n.id)!));
    for (const e of liveEdges(model)) out.push(graphEdge(e, al));
  }
  notes.forEach((note, i) => {
    out.push(`note ${q(note.text)} as N${i + 1}`);
    for (const l of note.links) if (al.has(l)) out.push(`N${i + 1} .. ${al.get(l)}`);
  });
  out.push('@enduml', '');
  return out.join('\n');
}

function classifier(n: DiagramNode, a: string): string[] {
  if (n.kind === 'collaboration') return [`usecase ${q(shown(n))} as ${a} <<pattern>>`];
  const st = (n.stereotypes ?? []).filter((s) => !['interface', 'abstract', 'enumeration'].includes(s));
  const keyword =
    n.kind === 'interface'
      ? 'interface'
      : n.kind === 'abstract'
        ? 'abstract class'
        : n.kind === 'enum' || n.kind === 'c-enum'
          ? 'enum'
          : 'class';
  if (n.kind === 'record' && !st.includes('record')) st.push('record');
  if (n.kind === 'struct' || n.kind === 'union' || n.kind === 'typedef') if (!st.includes(n.kind)) st.unshift(n.kind);
  const head = `${keyword} ${q(shown(n))} as ${a}${st.map((s) => ` <<${s}>>`).join('')} {`;
  const body: string[] = [];
  for (const m of n.attributes ?? []) body.push(`  {field}${mods(m)} ${line(formatAttribute(m))}`);
  for (const m of n.operations ?? []) body.push(`  {method}${mods(m)} ${line(formatOperation(m))}`);
  return [head, ...body, '}'];
}

const mods = (m: Member) =>
  (m.flags?.includes('static') ? ' {static}' : '') + (m.flags?.includes('abstract') ? ' {abstract}' : '');

/** `"role mult"` near one end, or nothing. */
function endLabel(role?: string, mult?: string): string {
  const t = [role, mult].filter(Boolean).join(' ');
  return t ? ` ${q(t)}` : '';
}

function umlEdge(e: DiagramEdge, al: Map<string, string>): string {
  const f = al.get(e.from.node)!;
  const t = al.get(e.to.node)!;
  const fl = endLabel(e.from.role, e.from.multiplicity);
  const tl = endLabel(e.to.role, e.to.multiplicity);
  const label = e.label ? ` : ${line(e.label)}` : '';
  switch (e.kind) {
    case 'generalization':
      return `${t} <|-- ${f}`;
    case 'realization':
      return `${t} <|.. ${f}`;
    case 'composition':
    case 'aggregation': {
      const d = e.kind === 'composition' ? '*' : 'o';
      return `${f}${fl} ${d}--${e.to.navigable ? '>' : ''}${tl} ${t}${label}`;
    }
    case 'nesting':
      return `${t} +-- ${f}`;
    case 'binding':
      return `${f} ..${tl} ${t}`;
    case 'dependency':
    case 'uses':
      return `${f} ..> ${t}${label}`;
    default: {
      const arrow =
        e.from.navigable && e.to.navigable ? '<-->' : e.to.navigable ? '-->' : e.from.navigable ? '<--' : '--';
      return `${f}${fl} ${arrow}${tl} ${t}${label}`;
    }
  }
}

function table(n: DiagramNode, a: string): string[] {
  const cols = n.attributes ?? [];
  const keys = cols.filter(isKey);
  const rest = cols.filter((c) => !isKey(c));
  const col = (c: Member) => {
    const tags = [isKey(c) ? 'PK' : '', c.flags?.includes('fk') ? 'FK' : ''].filter(Boolean);
    const req = c.flags?.includes('notnull') || isKey(c) ? '*' : '';
    return `  ${req}${line(c.name)}${c.type ? ` : ${line(c.type)}` : ''}${tags.map((x) => ` <<${x}>>`).join('')}`;
  };
  return [
    `entity ${q(shown(n))} as ${a}${n.kind === 'view' ? ' <<view>>' : ''} {`,
    ...keys.map(col),
    ...(keys.length && rest.length ? ['  --'] : []),
    ...rest.map(col),
    '}',
  ];
}

/** Crow's foot ends from a multiplicity; `left` is the end written on the left of the arrow. */
function crow(mult: string | undefined, left: boolean): string {
  const m = mult ?? '1';
  const many = /\*|n|m/i.test(m);
  const optional = m.startsWith('0');
  if (many) return left ? (optional ? '}o' : '}|') : optional ? 'o{' : '|{';
  return left ? (optional ? '|o' : '||') : optional ? 'o|' : '||';
}

function erEdge(e: DiagramEdge, al: Map<string, string>): string {
  // The referenced table on the left, the referencing one on the right.
  const label = e.from.column ? ` : ${line(e.from.column)}` : '';
  return `${al.get(e.to.node)} ${crow(e.to.multiplicity, true)}--${crow(e.from.multiplicity, false)} ${al.get(e.from.node)}${label}`;
}

function element(n: DiagramNode, a: string): string {
  const kw: Record<string, string> = {
    terminator: 'usecase',
    process: 'rectangle',
    decision: 'hexagon',
    io: 'card',
    subroutine: 'rectangle',
    connector: 'circle',
    external: 'rectangle',
    'source-file': 'file',
    'header-file': 'file',
    script: 'file',
  };
  const extra = n.kind === 'external' ? ' #line.dashed' : n.kind === 'subroutine' ? ' <<subroutine>>' : '';
  return n.kind === 'connector'
    ? `circle ${q(shown(n))} as ${a}`
    : `${kw[n.kind] ?? 'rectangle'} ${q(shown(n))} as ${a}${extra}`;
}

function graphEdge(e: DiagramEdge, al: Map<string, string>): string {
  const dashed = e.kind === 'dependency' || e.kind === 'uses' || e.kind === 'source';
  const label = e.label ? ` : ${line(e.label)}` : '';
  return `${al.get(e.from.node)} ${dashed ? '..>' : '-->'} ${al.get(e.to.node)}${label}`;
}

function chen(model: DiagramModel, title?: string): string {
  const al = aliases(model, 'E');
  const out: string[] = ['@startchen'];
  if (title) out.push(`title ${line(title)}`);
  const attr = (m: Member, i: number) => {
    const name = isIdent(m.name) ? m.name : `${q(m.name)} as A${i}`;
    const tags = [isKey(m) ? '<<key>>' : '', m.flags?.includes('multivalued') ? '<<multi>>' : ''].filter(Boolean);
    return `  ${name}${tags.map((t) => ` ${t}`).join('')}`;
  };
  let k = 0;
  for (const n of model.nodes) {
    const rel = n.kind === 'relationship' || n.kind === 'identifying-relationship';
    const tag =
      n.kind === 'weak-entity' ? ' <<weak>>' : n.kind === 'identifying-relationship' ? ' <<identifying>>' : '';
    // An unnamed relationship (the user has not named the rhombus yet): @startchen rejects "".
    out.push(`${rel ? 'relationship' : 'entity'} ${q(shown(n) || ' ')} as ${al.get(n.id)}${tag} {`);
    for (const m of n.attributes ?? []) out.push(attr(m, ++k));
    out.push('}');
  }
  for (const e of liveEdges(model)) {
    if (e.kind !== 'participation') continue;
    // PlantUML writes the relationship first; the cardinality sits on the entity's line.
    const [rel, ent] = model.nodes.find((n) => n.id === e.to.node)?.kind.includes('relationship')
      ? [e.to, e.from]
      : [e.from, e.to];
    const card = rel.multiplicity ?? ent.multiplicity ?? '';
    const c = card ? (/^[\w]+$/.test(card) ? card : `(${card})`) : '';
    const total = ent.total || rel.total;
    out.push(`${al.get(rel.node)} ${total ? `=${c}=` : `-${c}-`} ${al.get(ent.node)}`);
  }
  for (const [parent, children] of isaGroups(model)) {
    const ids = children.map((c) => al.get(c)!).filter(Boolean);
    if (ids.length === 1) out.push(`${al.get(parent)} ->- ${ids[0]}`);
    else out.push(`${al.get(parent)} ->- o { ${ids.join(', ')} }`);
  }
  out.push('@endchen', '');
  return out.join('\n');
}
