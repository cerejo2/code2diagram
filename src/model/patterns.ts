// Design patterns found in Java class diagrams (Phase 5). The analyzer reports
// every instance it finds; the editor draws only the patterns whose measured
// precision passed the threshold (`enabled`, set from `npm run bench`).
import type { DiagramEdge, DiagramModel, DiagramNode, PatternInstance, PatternName } from './types';

export interface PatternSpec {
  /** Display name, the same in Portuguese and English. */
  title: string;
  /** The role that identifies an instance: two instances are the same when this class is. */
  key: string;
  /** Every role, in drawing order (the key role first). */
  roles: readonly string[];
  /** Shown in the editor: precision ≥ 90% over all fixtures, public and private. */
  enabled: boolean;
}

export const PATTERN_THRESHOLD = 0.9;

export const PATTERNS: Record<PatternName, PatternSpec> = {
  decorator: {
    title: 'Decorator',
    key: 'decorator',
    roles: ['decorator', 'component', 'concreteComponent', 'concreteDecorator'],
    enabled: true,
  },
  composite: {
    title: 'Composite',
    key: 'composite',
    roles: ['composite', 'component', 'leaf'],
    enabled: true,
  },
  adapter: {
    title: 'Adapter',
    key: 'adapter',
    roles: ['adapter', 'target', 'adaptee'],
    enabled: true,
  },
  bridge: {
    title: 'Bridge',
    key: 'implementor',
    roles: ['implementor', 'concreteImplementor', 'abstraction', 'refinedAbstraction'],
    enabled: true,
  },
  observer: {
    title: 'Observer',
    key: 'subject',
    roles: ['subject', 'observer', 'concreteObserver'],
    enabled: false,
  },
  strategy: {
    title: 'Strategy',
    key: 'context',
    roles: ['context', 'strategy', 'concreteStrategy'],
    enabled: false,
  },
  factory: {
    title: 'Factory',
    key: 'factory',
    roles: ['factory', 'product', 'concreteProduct', 'concreteFactory'],
    enabled: true,
  },
  builder: {
    title: 'Builder',
    key: 'builder',
    roles: ['builder', 'concreteBuilder', 'director', 'product'],
    enabled: true,
  },
  singleton: {
    title: 'Singleton',
    key: 'singleton',
    roles: ['singleton'],
    enabled: false,
  },
  prototype: {
    title: 'Prototype',
    key: 'prototype',
    roles: ['prototype', 'concretePrototype', 'registry'],
    enabled: true,
  },
};

/** The node id of an instance's key role. */
export function keyNode(p: { pattern: PatternName; roles: readonly { role: string; node: string }[] }): string {
  const key = PATTERNS[p.pattern].key;
  return p.roles.find((r) => r.role === key)?.node ?? p.roles[0]?.node ?? '';
}

type Locale = 'pt' | 'en';

/** Role names as a diagram shows them, next to each class. */
export const ROLE_LABELS: Record<Locale, Record<string, string>> = {
  pt: {
    decorator: 'decorador',
    component: 'componente',
    concreteComponent: 'componente concreto',
    concreteDecorator: 'decorador concreto',
    composite: 'composto',
    leaf: 'folha',
    adapter: 'adaptador',
    target: 'alvo',
    adaptee: 'adaptado',
    implementor: 'implementador',
    concreteImplementor: 'implementador concreto',
    abstraction: 'abstração',
    refinedAbstraction: 'abstração refinada',
    subject: 'sujeito',
    observer: 'observador',
    concreteObserver: 'observador concreto',
    context: 'contexto',
    strategy: 'estratégia',
    concreteStrategy: 'estratégia concreta',
    factory: 'fábrica',
    product: 'produto',
    concreteProduct: 'produto concreto',
    concreteFactory: 'fábrica concreta',
    builder: 'construtor',
    concreteBuilder: 'construtor concreto',
    director: 'diretor',
    singleton: 'singleton',
    prototype: 'protótipo',
    concretePrototype: 'protótipo concreto',
    registry: 'registo',
  },
  en: {
    decorator: 'decorator',
    component: 'component',
    concreteComponent: 'concrete component',
    concreteDecorator: 'concrete decorator',
    composite: 'composite',
    leaf: 'leaf',
    adapter: 'adapter',
    target: 'target',
    adaptee: 'adaptee',
    implementor: 'implementor',
    concreteImplementor: 'concrete implementor',
    abstraction: 'abstraction',
    refinedAbstraction: 'refined abstraction',
    subject: 'subject',
    observer: 'observer',
    concreteObserver: 'concrete observer',
    context: 'context',
    strategy: 'strategy',
    concreteStrategy: 'concrete strategy',
    factory: 'factory',
    product: 'product',
    concreteProduct: 'concrete product',
    concreteFactory: 'concrete factory',
    builder: 'builder',
    concreteBuilder: 'concrete builder',
    director: 'director',
    singleton: 'singleton',
    prototype: 'prototype',
    concretePrototype: 'concrete prototype',
    registry: 'registry',
  },
};

/** Roles drawn as lines; the concrete members of a family are listed in the inspector only, so the drawing stays readable. */
export const drawnRole = (role: string): boolean =>
  !role.startsWith('concrete') && role !== 'leaf' && role !== 'refinedAbstraction';

/** The patterns that pass the threshold and are in the model. */
export function shownPatterns(model: DiagramModel): PatternInstance[] {
  return (model.patterns ?? []).filter((p) => PATTERNS[p.pattern].enabled);
}

/**
 * The model with each shown pattern drawn as a UML collaboration: a node (a dashed ellipse with the
 * pattern's name) and a role binding (a dashed line, the role next to the class) to each class that
 * plays one of its main roles.
 */
export function withPatterns(model: DiagramModel, locale: Locale): DiagramModel {
  const ids = new Set(model.nodes.map((n) => n.id));
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  for (const p of shownPatterns(model)) {
    const roles = p.roles.filter((r) => ids.has(r.node) && drawnRole(r.role));
    if (!roles.length) continue;
    nodes.push({
      id: p.id,
      kind: 'collaboration',
      name: PATTERNS[p.pattern].title,
      ref: p.evidence[0]?.ref,
      evidence: p.evidence,
    });
    for (const r of roles)
      edges.push({
        id: `binding:${p.id}->${r.node}#${r.role}`,
        kind: 'binding',
        from: { node: p.id },
        to: { node: r.node, role: ROLE_LABELS[locale][r.role] ?? r.role },
        confidence: p.confidence,
        evidence: p.evidence,
      });
  }
  return nodes.length ? { ...model, nodes: [...model.nodes, ...nodes], edges: [...model.edges, ...edges] } : model;
}
