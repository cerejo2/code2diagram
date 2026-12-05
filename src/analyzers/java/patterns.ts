// Design pattern detection (Phase 5). Each rule reads the structure the class
// diagram already shows (supertypes, fields, who creates what, who calls what)
// and names the roles, with the lines that justify them. The rules are
// structural, so they say what the code does, not what its author intended:
// Strategy and Bridge, for instance, differ only in whether the class that
// holds the reference is itself part of a project abstraction.
import type { Node } from 'web-tree-sitter';
import type { Evidence, PatternInstance, PatternName, PatternRole } from '../../model/types';
import { PATTERNS } from '../../model/patterns';
import { evidence, refOf } from '../shared/evidence';
import { snippet, unparen, walk } from './ast';
import type { JField, JMethod, JType } from './collect';
import { nodeKindOf } from './build';
import { nodeId } from '../shared/ids';
import { type FieldRelation, fieldRelations } from './relations';
import type { Resolver } from './resolve';

const ADD_METHODS =
  /^(add|addIfAbsent|addElement|addLast|addFirst|offer|push|put|putIfAbsent|register|attach|subscribe)$/;
const COPY_METHODS = /^(clone|copy|deepCopy|duplicate|cloneWith)$/;
const ADAPTER_NAME = /(Adapter|Wrapper)$/;
const BUILD_NAME = /^(build|create|make|construct|assemble|result|getResult|toProduct)$/;
const CALLBACK_NAME = /(Listener|Observer|Subscriber|Watcher|Handler)$/;

interface Ctx {
  types: readonly JType[];
  res: Resolver;
  shown: ReadonlySet<JType>;
  relations: Map<JType, FieldRelation[]>;
}

const isAbstraction = (t: JType) => t.decl === 'interface' || (t.decl === 'class' && t.mods.isAbstract);
const isConcrete = (t: JType) => (t.decl === 'class' && !t.mods.isAbstract) || t.decl === 'record' || t.decl === 'enum';

/** Project subtypes of `t` (not `t` itself), in declaration order. */
function subtypes(c: Ctx, t: JType): JType[] {
  return c.types.filter((x) => x !== t && c.res.isSubtype(x, t));
}

/** Does `m` implement or override a method declared in `sup` or its ancestors (same name and arity)? */
function overridesFrom(c: Ctx, m: JMethod, sup: JType): boolean {
  if (m.ctor) return false;
  return c.res
    .ancestors(sup)
    .some((a) => a.methods.some((x) => x.name === m.name && x.params.length === m.params.length));
}

/** Name of the field an expression reads: `f`, `this.f`. */
function fieldRead(node: Node | null): string | undefined {
  const o = unparen(node);
  if (!o) return undefined;
  if (o.type === 'identifier') return o.text;
  if (o.type === 'field_access' && o.childForFieldName('object')?.type === 'this')
    return o.childForFieldName('field')?.text;
  return undefined;
}

function nodesOf(body: Node | null, type: string): Node[] {
  if (!body) return [];
  const out: Node[] = [];
  walk(body, (n) => {
    if (n.type === type) out.push(n);
  });
  return out;
}

/** Calls made on a field inside a method: `f.m(...)` or `this.f.m(...)`. */
function callsOn(m: JMethod, field: string): Node[] {
  return nodesOf(m.body, 'method_invocation').filter((i) => fieldRead(i.childForFieldName('object')) === field);
}

/** Does `m` call the field, directly or through another method of the same class that does? */
function delegates(t: JType, m: JMethod, field: string, seen = new Set<JMethod>()): boolean {
  if (seen.has(m)) return false;
  seen.add(m);
  if (callsOn(m, field).length) return true;
  for (const i of nodesOf(m.body, 'method_invocation')) {
    const o = i.childForFieldName('object');
    if (o && o.type !== 'this') continue;
    const name = i.childForFieldName('name')?.text;
    for (const own of t.methods) if (own.name === name && delegates(t, own, field, seen)) return true;
  }
  return false;
}

const containsNode = (outer: Node, inner: Node) =>
  inner.startIndex >= outer.startIndex && inner.endIndex <= outer.endIndex;

/** Does `m` assign one of `t`'s own fields (`x = ...`, `this.x = ...`, `x++`)? */
function writesOwnField(t: JType, m: JMethod): boolean {
  if (m.ctor) return false;
  const names = new Set(t.fields.filter((f) => !f.mods.isStatic).map((f) => f.name));
  const locals = new Set([...m.params.map((p) => p.name)]);
  for (const d of nodesOf(m.body, 'variable_declarator')) {
    const n = d.childForFieldName('name')?.text;
    if (n) locals.add(n);
  }
  const target = (n: Node | null) => {
    const o = unparen(n);
    if (!o) return undefined;
    if (o.type === 'field_access' && o.childForFieldName('object')?.type === 'this')
      return o.childForFieldName('field')?.text;
    if (o.type === 'identifier' && !locals.has(o.text)) return o.text;
    return undefined;
  };
  for (const a of nodesOf(m.body, 'assignment_expression'))
    if (names.has(target(a.childForFieldName('left')) ?? '')) return true;
  for (const u of nodesOf(m.body, 'update_expression'))
    if (names.has(target(u.namedChildren[0] ?? null) ?? '')) return true;
  return false;
}

/** Does `m` call another method of its own class by name (`name(...)` or `this.name(...)`)? */
function callsOwn(m: JMethod, name: string): boolean {
  return nodesOf(m.body, 'method_invocation').some((i) => {
    const o = i.childForFieldName('object');
    return (!o || o.type === 'this') && i.childForFieldName('name')?.text === name;
  });
}

/** True when a type (with its project ancestors) keeps no instance state: a pure behaviour. */
function stateless(c: Ctx, t: JType): boolean {
  return c.res.ancestors(t).every((a) => a.fields.every((f) => f.mods.isStatic || f.enumConstant));
}

/** The project types a body creates with `new`. */
function created(c: Ctx, t: JType, body: Node | null): { type: JType; at: Node }[] {
  const out: { type: JType; at: Node }[] = [];
  for (const n of nodesOf(body, 'object_creation_expression')) {
    const tn = n.childForFieldName('type');
    const r = tn ? c.res.resolveTypeNode(tn, t) : undefined;
    if (r) out.push({ type: r, at: n });
  }
  return out;
}

const returnType = (c: Ctx, t: JType, m: JMethod) =>
  m.returnNode ? c.res.resolveTypeNode(m.returnNode, t) : undefined;

const ref = (t: JType, n: Node) => refOf(n, t.file.path);

/**
 * A field written from a parameter (`this.f = p`) in a constructor or any method; with `afterConstruction`,
 * only outside constructors (the value can be swapped later).
 */
function setFromParameter(t: JType, f: JField, afterConstruction = false): Node | undefined {
  for (const m of t.methods) {
    if (afterConstruction && m.ctor) continue;
    const params = new Set(m.params.map((p) => p.name));
    for (const a of nodesOf(m.body, 'assignment_expression')) {
      if (fieldRead(a.childForFieldName('left')) !== f.name) continue;
      const right = unparen(a.childForFieldName('right'));
      if (right?.type === 'identifier' && params.has(right.text)) return a;
    }
  }
  return undefined;
}

class Found {
  readonly list: PatternInstance[] = [];
  private readonly keys = new Set<string>();
  add(
    pattern: PatternName,
    roles: [string, JType | readonly JType[] | undefined][],
    confidence: number,
    ev: Evidence[],
  ) {
    const out: PatternRole[] = [];
    for (const [role, v] of roles) {
      const list = Array.isArray(v) ? v : v ? [v as JType] : [];
      for (const t of list) out.push({ role, node: nodeId(nodeKindOf(t), t.qname) });
    }
    const key = PATTERNS[pattern].key;
    const keyRole = out.find((r) => r.role === key);
    if (!keyRole) return;
    const id = `pattern:${pattern}:${keyRole.node}`;
    if (this.keys.has(id)) return;
    this.keys.add(id);
    this.list.push({ id, pattern, roles: out, confidence: Math.min(1, confidence), evidence: ev });
  }
}

// ---------------------------------------------------------------- the rules

/** Decorator: D is a C and holds one C it delegates to. Composite: K is a C and holds many. */
function decoratorAndComposite(c: Ctx, out: Found) {
  for (const d of c.types) {
    if (d.decl !== 'class') continue;
    for (const r of c.relations.get(d) ?? []) {
      const comp = r.target;
      if (comp === d || !isAbstraction(comp) || !c.res.isSubtype(d, comp)) continue;
      const delegating = d.methods.filter((m) => overridesFrom(c, m, comp) && callsOn(m, r.field.name).length);
      const subOfD = subtypes(c, d);
      const others = subtypes(c, comp).filter((x) => x !== d && !c.res.isSubtype(x, d) && isConcrete(x));
      const implementsLine = evidence('pattern.is-a', d.ref, `${d.name} is a ${comp.name}`);
      if (r.multiplicity === '0..*') {
        // Composite: a collection of its own supertype, filled from outside.
        const adds = d.methods.some((m) =>
          callsOn(m, r.field.name).some((i) => ADD_METHODS.test(i.childForFieldName('name')?.text ?? '')),
        );
        if (!adds && r.kind !== 'aggregation') continue;
        const ev = [
          implementsLine,
          evidence('pattern.composite.children', r.field.ref, `${r.field.name}: ${r.field.type}`),
        ];
        if (delegating[0]) {
          const call = callsOn(delegating[0], r.field.name)[0]!;
          ev.push(evidence('pattern.composite.forwards', ref(d, call), snippet(call)));
        }
        out.add(
          'composite',
          [
            ['composite', d],
            ['component', comp],
            ['leaf', others],
          ],
          delegating.length ? 0.9 : 0.75,
          ev,
        );
        continue;
      }
      // The textbook decorator keeps the wrapped object in an abstract class and lets its subclasses delegate.
      const viaSubclass = d.mods.isAbstract
        ? subOfD.flatMap((x) =>
            x.methods
              .filter((m) => overridesFrom(c, m, comp) && callsOn(m, r.field.name).length)
              .map((m) => ({ t: x, m })),
          )
        : [];
      const first = delegating[0] ? { t: d, m: delegating[0] } : viaSubclass[0];
      if (!first) continue;
      const call = callsOn(first.m, r.field.name)[0]!;
      const from = setFromParameter(d, r.field);
      if (!from) continue; // a decorator wraps an object it is given
      out.add(
        'decorator',
        [
          ['decorator', d],
          ['component', comp],
          ['concreteComponent', others],
          ['concreteDecorator', subOfD.filter(isConcrete)],
        ],
        0.9,
        [
          implementsLine,
          evidence('pattern.decorator.wraps', ref(d, from), snippet(from)),
          evidence('pattern.decorator.delegates', ref(first.t, call), snippet(call)),
        ],
      );
    }
  }
}

/** Adapter: A is a T and turns T's calls into calls on an unrelated object it holds (or extends). */
function adapter(c: Ctx, out: Found) {
  for (const a of c.types) {
    if (!isConcrete(a) || a.decl !== 'class') continue;
    const targets = c.res.supertypes(a).filter((s) => s.decl === 'interface' || s.mods.isAbstract);
    for (const target of targets) {
      const implementing = a.methods.filter((m) => overridesFrom(c, m, target));
      if (!implementing.length) continue;
      // Object adapter: a field of a type unrelated to the target, given from outside, that the target's methods call.
      for (const r of c.relations.get(a) ?? []) {
        const x = r.target;
        if (
          r.multiplicity === '0..*' ||
          x === a ||
          x.outer === a ||
          c.res.isSubtype(x, target) ||
          c.res.isSubtype(a, x)
        )
          continue;
        if (subtypes(c, x).filter(isConcrete).length >= 2) continue; // a family to choose from: Strategy or Bridge
        const given = setFromParameter(a, r.field);
        if (!given) continue;
        const delegating = implementing.filter((m) => delegates(a, m, r.field.name));
        if (!delegating.length) continue;
        // Structure alone cannot tell an adapter from any class that implements an interface by calling a
        // helper it is given (a service and its repository): the object adapter must also say what it is.
        if (!ADAPTER_NAME.test(a.simple)) continue;
        const call = delegating.map((m) => callsOn(m, r.field.name)[0]).find((n) => !!n);
        const share = delegating.length / implementing.length;
        const ev = [
          evidence('pattern.is-a', a.ref, `${a.name} is a ${target.name}`),
          evidence('pattern.adapter.adaptee', ref(a, given), snippet(given)),
        ];
        if (call) ev.push(evidence('pattern.adapter.translates', ref(a, call), snippet(call)));
        out.add(
          'adapter',
          [
            ['adapter', a],
            ['target', target],
            ['adaptee', x],
          ],
          0.9 + (share >= 0.5 ? 0.05 : 0),
          ev,
        );
      }
      // Class adapter: extends a concrete class that is not a target and implements the target.
      const sup = c.res.supertypes(a)[0];
      if (
        sup &&
        a.superclass &&
        sup !== target &&
        isConcrete(sup) &&
        !c.res.isSubtype(sup, target) &&
        target.decl === 'interface'
      ) {
        const inherited = new Set(c.res.ancestors(sup).flatMap((x) => x.methods.map((m) => m.name)));
        const callsSuper = implementing.filter((m) =>
          nodesOf(m.body, 'method_invocation').some((i) => {
            const o = i.childForFieldName('object');
            const name = i.childForFieldName('name')?.text ?? '';
            return (!o || o.type === 'super' || o.type === 'this') && inherited.has(name) && name !== m.name;
          }),
        );
        if (callsSuper.length * 2 >= implementing.length && callsSuper.length) {
          out.add(
            'adapter',
            [
              ['adapter', a],
              ['target', target],
              ['adaptee', sup],
            ],
            /Adapter$/.test(a.simple) ? 0.9 : 0.7,
            [
              evidence('pattern.is-a', a.ref, `${a.name} is a ${target.name} and extends ${sup.name}`),
              evidence(
                'pattern.adapter.translates',
                callsSuper[0]!.ref,
                `${callsSuper[0]!.name} calls an inherited ${sup.name} method`,
              ),
            ],
          );
        }
      }
    }
  }
}

/** Strategy and Bridge: H holds one object of an abstraction with several implementations, given from outside, and calls it. */
function strategyAndBridge(c: Ctx, out: Found, builders: ReadonlySet<JType>) {
  for (const h of c.types) {
    if (h.decl !== 'class' && h.decl !== 'record') continue;
    for (const r of c.relations.get(h) ?? []) {
      const s = r.target;
      if (r.multiplicity === '0..*' || !isAbstraction(s) || c.res.isSubtype(h, s) || builders.has(s)) continue;
      if (!stateless(c, s)) continue; // an entity with state of its own is plain polymorphism, not a swappable behaviour
      const impls = subtypes(c, s).filter(isConcrete);
      if (impls.length < 2) continue;
      const from = setFromParameter(h, r.field) ?? (r.field.component ? r.field.node : undefined);
      if (!from) continue;
      // Swappable: set again after construction, or a family of pure behaviours. A part of the object
      // (a canvas's background shape) is given once and its implementations carry state of their own.
      const reassigned = setFromParameter(h, r.field, true);
      if (!reassigned && !impls.every((x) => stateless(c, x))) continue;
      // The textbook Bridge keeps the reference in an abstract class whose subclasses use it.
      const refined = h.mods.isAbstract ? subtypes(c, h).filter(isConcrete) : [];
      const users = [h, ...refined];
      const call = users.flatMap((u) => u.methods.flatMap((m) => callsOn(m, r.field.name).map((n) => ({ u, n }))))[0];
      if (!call) continue;
      const abstraction =
        h.mods.isAbstract && refined.length
          ? h
          : c.res.supertypes(h).find((x) => x !== s && isAbstraction(x) && !c.res.isSubtype(x, s));
      const ev = [
        evidence(
          'pattern.strategy.holds',
          r.field.ref,
          `${r.field.name}: ${r.field.type}, with ${impls.length} implementations`,
        ),
        evidence('pattern.strategy.given', ref(h, from), snippet(from)),
        evidence('pattern.strategy.calls', ref(call.u, call.n), snippet(call.n)),
      ];
      if (abstraction === h) {
        out.add(
          'bridge',
          [
            ['implementor', s],
            ['concreteImplementor', impls],
            ['abstraction', h],
            ['refinedAbstraction', refined],
          ],
          0.85,
          [
            evidence(
              'pattern.bridge.abstraction',
              h.ref,
              `${h.name} is abstract and its subclasses use ${r.field.name}`,
            ),
            ...ev,
          ],
        );
      } else if (abstraction) {
        out.add(
          'bridge',
          [
            ['implementor', s],
            ['concreteImplementor', impls],
            ['abstraction', abstraction],
            ['refinedAbstraction', h],
          ],
          0.75,
          [evidence('pattern.bridge.abstraction', h.ref, `${h.name} is a ${abstraction.name}`), ...ev],
        );
      } else
        out.add(
          'strategy',
          [
            ['context', h],
            ['strategy', s],
            ['concreteStrategy', impls],
          ],
          0.8,
          ev,
        );
    }
  }
}

/** Observer: S keeps a list of O, filled by a register method, and calls each O. */
function observer(c: Ctx, out: Found) {
  for (const s of c.types) {
    for (const r of c.relations.get(s) ?? []) {
      const o = r.target;
      if (r.multiplicity !== '0..*' || !isAbstraction(o) || c.res.isSubtype(s, o)) continue;
      const register = s.methods.find((m) =>
        callsOn(m, r.field.name).some((i) => ADD_METHODS.test(i.childForFieldName('name')?.text ?? '')),
      );
      if (!register) continue;
      // Notify: a loop over the list, or forEach, that calls each element.
      let notify: Node | undefined;
      for (const m of s.methods) {
        for (const loop of nodesOf(m.body, 'enhanced_for_statement')) {
          if (fieldRead(loop.childForFieldName('value')) !== r.field.name) continue;
          const v = loop.childForFieldName('name')?.text;
          const body = loop.childForFieldName('body');
          if (v && nodesOf(body, 'method_invocation').some((i) => fieldRead(i.childForFieldName('object')) === v))
            notify ??= loop;
        }
        for (const i of callsOn(m, r.field.name))
          if (/^forEach$/.test(i.childForFieldName('name')?.text ?? '')) notify ??= i;
      }
      if (!notify) continue;
      // The subject tells its observers that it changed: the loop runs where the subject's own state is
      // written (or is called from there), or the observer type is a callback by name. A room that
      // switches off its devices loops over a list in the same way, but nothing changed to report.
      const loopIn = s.methods.find((m) => m.body && containsNode(m.body, notify!));
      const changes = (m: JMethod) => writesOwnField(s, m);
      const fromChange =
        !!loopIn && (changes(loopIn) || s.methods.some((m) => m !== loopIn && changes(m) && callsOwn(m, loopIn.name)));
      if (!fromChange && !CALLBACK_NAME.test(o.simple)) continue;
      out.add(
        'observer',
        [
          ['subject', s],
          ['observer', o],
          ['concreteObserver', subtypes(c, o).filter(isConcrete)],
        ],
        0.9,
        [
          evidence('pattern.observer.list', r.field.ref, `${r.field.name}: ${r.field.type}`),
          evidence('pattern.observer.register', register.ref, `${register.name} adds to ${r.field.name}`),
          evidence('pattern.observer.notify', ref(s, notify), snippet(notify)),
        ],
      );
    }
  }
}

/** Factory: a method that returns P and creates two or more kinds of P; or an abstract creator whose subclasses choose the product. */
function factory(c: Ctx, out: Found) {
  for (const f of c.types) {
    for (const m of f.methods) {
      if (m.ctor || !m.body) continue;
      const p = returnType(c, f, m);
      if (!p || p === f || c.res.isSubtype(f, p)) continue;
      const kinds = [...new Set(created(c, f, m.body).map((x) => x.type))].filter(
        (x) => x !== p && c.res.isSubtype(x, p),
      );
      if (kinds.length < 2) continue;
      const first = created(c, f, m.body).find((x) => kinds.includes(x.type))!;
      out.add(
        'factory',
        [
          ['factory', f],
          ['product', p],
          ['concreteProduct', kinds],
        ],
        0.9,
        [
          evidence('pattern.factory.returns', m.ref, `${m.name} returns ${p.name}`),
          evidence('pattern.factory.creates', ref(f, first.at), `creates ${kinds.map((k) => k.name).join(', ')}`),
        ],
      );
    }
  }
  // Factory Method: an abstract method returning P, implemented by subclasses that create their own P.
  for (const creator of c.types) {
    if (!isAbstraction(creator)) continue;
    for (const am of creator.methods.filter((m) => m.abstract)) {
      const p = returnType(c, creator, am);
      // The subclasses choose which kind of product: P is an abstraction and they create its subtypes.
      if (!p || !isAbstraction(p) || c.res.isSubtype(creator, p) || c.res.isSubtype(p, creator)) continue;
      const concrete: JType[] = [];
      const products: JType[] = [];
      let at: { t: JType; n: Node } | undefined;
      for (const sub of subtypes(c, creator)) {
        const impl = sub.methods.find((m) => m.name === am.name && m.params.length === am.params.length && m.body);
        if (!impl) continue;
        const made = created(c, sub, impl.body).filter(
          (x) => x.type !== sub && x.type !== p && c.res.isSubtype(x.type, p),
        );
        if (!made.length) continue;
        concrete.push(sub);
        products.push(...made.map((x) => x.type).filter((x) => !products.includes(x)));
        at ??= { t: sub, n: made[0]!.at };
      }
      if (!concrete.length || !at) continue;
      out.add(
        'factory',
        [
          ['factory', creator],
          ['product', p],
          ['concreteProduct', products],
          ['concreteFactory', concrete],
        ],
        0.85,
        [
          evidence('pattern.factory.method', am.ref, `abstract ${am.name}(): ${p.name}`),
          evidence('pattern.factory.creates', ref(at.t, at.n), snippet(at.n)),
        ],
      );
    }
  }
}

/** Builder: a fluent class (setters that return this, and a build method), or a builder interface with a director. */
function builder(c: Ctx, out: Found): Set<JType> {
  const gof = new Set<JType>();
  for (const b of c.types) {
    if (b.decl !== 'class') continue;
    const fluent = b.methods.filter((m) => {
      if (m.ctor || returnType(c, b, m) !== b) return false;
      return nodesOf(m.body, 'return_statement').some((r) => r.namedChildren[0]?.type === 'this');
    });
    if (fluent.length < 2) continue;
    // It must say it builds: a class named ...Builder, or a final method named build, create, make...
    const named = /Builder$/.test(b.simple);
    const build = b.methods.find((m) => {
      const p = returnType(c, b, m);
      return !m.ctor && !!p && p !== b && !c.res.isSubtype(b, p) && (named || BUILD_NAME.test(m.name));
    });
    if (!build) continue;
    const product = returnType(c, b, build)!;
    out.add(
      'builder',
      [
        ['builder', b],
        ['product', product],
      ],
      0.9,
      [
        evidence('pattern.builder.fluent', fluent[0]!.ref, `${fluent.length} methods return this`),
        evidence('pattern.builder.build', build.ref, `${build.name} returns ${product.name}`),
      ],
    );
  }
  // GoF: an abstract builder with several implementations, steered by a director.
  for (const b of c.types) {
    if (!isAbstraction(b)) continue;
    const impls = subtypes(c, b).filter(isConcrete);
    if (impls.length < 2) continue;
    const getter = b.methods.find((m) => {
      const p = returnType(c, b, m);
      return !!p && p !== b && !c.res.isSubtype(p, b) && !c.res.isSubtype(b, p) && m.params.length === 0;
    });
    if (!getter) continue;
    const product = returnType(c, b, getter)!;
    let director: JType | undefined;
    let steer: Node | undefined;
    for (const d of c.types) {
      if (d === b || c.res.isSubtype(d, b)) continue;
      for (const r of c.relations.get(d) ?? []) {
        if (r.target !== b || r.multiplicity === '0..*') continue;
        const names = new Set(
          d.methods.flatMap((m) => callsOn(m, r.field.name).map((i) => i.childForFieldName('name')?.text)),
        );
        if (names.size >= 3) {
          director = d;
          steer = d.methods.flatMap((m) => callsOn(m, r.field.name))[0];
        }
      }
    }
    if (!director && !/Builder$/.test(b.simple)) continue;
    gof.add(b);
    const ev = [evidence('pattern.builder.product', getter.ref, `${getter.name} returns ${product.name}`)];
    if (director && steer) ev.push(evidence('pattern.builder.director', ref(director, steer), snippet(steer)));
    out.add(
      'builder',
      [
        ['builder', b],
        ['concreteBuilder', impls],
        ['director', director],
        ['product', product],
      ],
      director ? 0.9 : 0.75,
      ev,
    );
  }
  return gof;
}

/** Singleton: only private constructors, a static field of its own type and a static method that returns it. */
function singleton(c: Ctx, out: Found) {
  for (const s of c.types) {
    if (s.decl !== 'class') continue;
    const ctors = s.methods.filter((m) => m.ctor);
    if (!ctors.length || ctors.some((m) => m.visibility !== '-')) continue;
    const field = s.fields.find((f) => f.mods.isStatic && f.typeNode && c.res.resolveTypeNode(f.typeNode, s) === s);
    // The accessor hands out the one stored instance; a value class with a private constructor makes a new one each time.
    const getter = s.methods.find(
      (m) =>
        m.mods.isStatic &&
        !m.ctor &&
        returnType(c, s, m) === s &&
        nodesOf(m.body, 'return_statement').some((r) => fieldRead(r.namedChildren[0] ?? null) === field?.name),
    );
    if (!field || !getter) continue;
    out.add('singleton', [['singleton', s]], 0.95, [
      evidence('pattern.singleton.private', ctors[0]!.ref, 'every constructor is private'),
      evidence('pattern.singleton.instance', field.ref, `static ${field.name}: ${s.name}`),
      evidence('pattern.singleton.access', getter.ref, `static ${getter.name}(): ${s.name}`),
    ]);
  }
}

/** Prototype: a copy method that subclasses implement, or that a registry calls to hand out copies. */
function prototype(c: Ctx, out: Found) {
  for (const p of c.types) {
    const copy = p.methods.find((m) => !m.ctor && COPY_METHODS.test(m.name) && returnType(c, p, m) === p);
    if (!copy) continue;
    const subs = subtypes(c, p).filter((s) => s.methods.some((m) => m.name === copy.name && m.body));
    // A registry: a map of p whose lookups hand out copies.
    let registry: JType | undefined;
    let regCall: Node | undefined;
    for (const r of c.types) {
      for (const rel of c.relations.get(r) ?? []) {
        if (rel.target !== p || rel.multiplicity !== '0..*' || !/Map</.test(rel.field.type)) continue;
        const call = r.methods
          .flatMap((m) => nodesOf(m.body, 'method_invocation'))
          .find((i) => i.childForFieldName('name')?.text === copy.name);
        if (call) {
          registry = r;
          regCall = call;
        }
      }
    }
    if (subs.length < 2 && !registry) continue;
    const ev = [evidence('pattern.prototype.copy', copy.ref, `${copy.name}(): ${p.name}`)];
    if (subs.length)
      ev.push(
        evidence('pattern.prototype.subclasses', subs[0]!.ref, `${subs.map((s) => s.name).join(', ')} copy themselves`),
      );
    if (registry && regCall) ev.push(evidence('pattern.prototype.registry', ref(registry, regCall), snippet(regCall)));
    out.add(
      'prototype',
      [
        ['prototype', p],
        ['concretePrototype', subs.filter(isConcrete)],
        ['registry', registry],
      ],
      registry ? 0.9 : 0.8,
      ev,
    );
  }
}

/** Every pattern instance among the shown types; roles on types that are not shown are dropped. */
export function detectPatterns(all: readonly JType[], shown: readonly JType[], res: Resolver): PatternInstance[] {
  const isShown = new Set(shown);
  const relations = new Map<JType, FieldRelation[]>();
  for (const t of all) relations.set(t, fieldRelations(t, res));
  const c: Ctx = { types: all, res, shown: isShown, relations };
  const out = new Found();
  decoratorAndComposite(c, out);
  adapter(c, out);
  const builders = builder(c, out);
  strategyAndBridge(c, out, builders);
  observer(c, out);
  factory(c, out);
  singleton(c, out);
  prototype(c, out);
  const ids = new Set(shown.map((t) => nodeId(nodeKindOf(t), t.qname)));
  return out.list
    .map((p) => ({ ...p, roles: p.roles.filter((r) => ids.has(r.node)) }))
    .filter((p) => p.roles.some((r) => r.role === PATTERNS[p.pattern].key))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
