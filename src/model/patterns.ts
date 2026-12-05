// Design patterns found in Java class diagrams (Phase 5). The analyzer reports
// every instance it finds; the editor draws only the patterns whose measured
// precision passed the threshold (`enabled`, set from `npm run bench`).
import type { PatternName } from './types';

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
