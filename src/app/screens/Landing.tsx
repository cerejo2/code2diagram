// The landing page. The hero is the product: real code of a public example,
// a set square reading it, and the engine's real diagram assembling itself on
// the right (spec: design-system/esquadro/pages/landing-spec.md).
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatPercent, useLocale, useT, type Key } from '../../i18n';
import type { DiagramKind, Lang } from '../../model/types';
import { edgeSentence } from '../../render/notations/edges';
import { loadBench } from '../bench';
import { Canvas, type Focus } from '../Canvas';
import { buildExcerpt, type Line } from '../landing/excerpt';
import { captureBoxes, playHero, playMorph, type HeroParts } from '../landing/heroMotion';
import { prefersReducedMotion } from '../motion';
import { formatRoute } from '../router';
import { DEFAULT_FILTERS } from '../state/edits';
import { analyze, openProject, type ProjectRef } from '../state/project';
import { drawDefault } from '../thumbnail';
import { ArrowRight, Replay } from '../ui/icons';
import { useAsync } from '../useAsync';

interface Pick {
  lang: Lang;
  name: string;
  kind: DiagramKind;
}

const HERO: Pick[] = [
  { lang: 'java', name: 'festival', kind: 'java.class' },
  { lang: 'c', name: 'ring-buffer', kind: 'c.struct' },
  { lang: 'bash', name: 'lib-source', kind: 'bash.callgraph' },
  { lang: 'sql', name: 'shop-mysql', kind: 'sql.crowsfoot' },
];

const GALLERY: Pick[] = [
  { lang: 'bash', name: 'installer', kind: 'bash.flowchart' },
  { lang: 'sql', name: 'shop-mysql', kind: 'sql.chen' },
  { lang: 'sql', name: 'clinic-postgres', kind: 'sql.relational' },
  { lang: 'c', name: 'dice-stats', kind: 'c.callgraph' },
];

const refOf = (p: Pick): ProjectRef => ({ type: 'example', lang: p.lang, name: p.name });

export function Landing() {
  const t = useT();
  return (
    <div className="landing">
      <Hero />
      <Gallery />
      <Evidence />
      <Numbers />
      <footer className="foot-line">
        <span>{t('landing.footer')}</span>
        <a href="https://github.com/cerejo2/esquadro-diagrams" rel="noopener">
          GitHub
        </a>
        <a href="#/precisao">{t('nav.accuracy')}</a>
        <a href="#/sobre">{t('nav.about')}</a>
      </footer>
    </div>
  );
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function Hero() {
  const t = useT();
  const locale = useLocale();
  const [pick, setPick] = useState(0);
  const [replay, setReplay] = useState(0);
  const [hover, setHover] = useState<Focus>(null);
  const p = HERO[pick]!;
  const data = useAsync(`hero|${pick}|${locale}`, async () => {
    const project = await openProject(refOf(p));
    const drawn = await drawDefault(project, p.kind, locale);
    const model = await analyze(project, p.kind, DEFAULT_FILTERS, locale);
    const scene = drawn.scene!;
    return { scene, lines: buildExcerpt(model, scene, project.files), files: project.files.length };
  });
  const shown = data.value;
  const showing = data.doneKey ? Number(data.doneKey.split('|')[1]) : pick;

  const root = useRef<HTMLElement>(null);
  const code = useRef<HTMLDivElement>(null);
  const square = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  const [stage, size] = useSize<HTMLDivElement>();
  const running = useRef<Animation[]>([]);
  const played = useRef<string | null>(null);
  const morphFrom = useRef<DOMRect[] | null>(null);

  const scene = shown?.scene;
  const k = scene && size.w ? Math.min(1, (size.w - 32) / scene.width, (size.h - 32) / scene.height) : 0;

  useLayoutEffect(() => {
    if (!scene || !k) return;
    const token = `${data.doneKey}|${replay}`;
    if (played.current === token) return;
    const parts = (): HeroParts | null =>
      root.current && code.current && square.current && layer.current && svg.current
        ? { root: root.current, code: code.current, square: square.current, layer: layer.current, svg: svg.current }
        : null;
    const first = played.current === null;
    played.current = token;
    for (const a of running.current) a.cancel();
    running.current = [];
    // The stage is held invisible (class "hold") until the choreography owns it.
    const release = () => root.current?.classList.remove('hold');
    if (prefersReducedMotion()) return release();
    const run = () => {
      const pp = parts();
      if (!pp) return;
      const from = morphFrom.current;
      morphFrom.current = null;
      running.current = from?.length ? playMorph(pp, scene, from) : playHero(pp, scene, first ? 900 : 120);
      release();
    };
    // Flights start from the code's real glyph positions: wait for the fonts.
    if (document.fonts.status === 'loaded') run();
    else void document.fonts.ready.then(run);
  }, [scene, k, replay, data.doneKey]);
  useEffect(() => () => running.current.forEach((a) => a.cancel()), []);

  const choose = (i: number) => {
    if (i === pick) return;
    morphFrom.current = captureBoxes(svg.current, scene);
    setPick(i);
  };
  const onChipsKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (pick + d + HERO.length) % HERO.length;
    choose(next);
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };

  const evidence = (() => {
    if (!scene || !hover) return null;
    if (hover.type === 'edge') return scene.edges.find((e) => e.id === hover.id)?.sentence ?? null;
    const n = scene.nodes.find((x) => x.id === hover.id);
    return n ? `${n.aria}${n.source ? ` · ${n.source}` : ''}` : null;
  })();
  const sp = HERO[showing] ?? p;

  return (
    <section className="hero hold" ref={root} aria-labelledby="hero-h">
      <div className="hero-text">
        <div className="hero-title">
          <p className="eyebrow rise" style={{ ['--i' as string]: 0 }}>
            {t('landing.eyebrow')}
          </p>
          <h1 id="hero-h">
            <span className="rise" style={{ ['--i' as string]: 1 }}>
              {t('landing.title1')}
            </span>
            <span className="rise accent-line" style={{ ['--i' as string]: 2 }}>
              {t('landing.title2')}
            </span>
          </h1>
        </div>
        <div className="hero-side">
          <p className="lede rise" style={{ ['--i' as string]: 3 }}>
            {t('landing.sub')}
          </p>
          <div className="row wrap rise" style={{ ['--i' as string]: 4 }}>
            <a className="btn primary lg" href="#/app">
              {t('landing.cta')}
              <ArrowRight size={18} />
            </a>
            <a className="btn lg" href="#/exemplo/java/festival/class">
              {t('landing.ctaExample')}
            </a>
          </div>
          <p className="note mono rise" style={{ ['--i' as string]: 5 }}>
            {t('landing.privacy')}
          </p>
        </div>
      </div>

      <div className="table rise" style={{ ['--i' as string]: 4 }}>
        <div className="code-pane">
          <div className="pane-head">
            <span>{t('landing.code')}</span>
            <span className="muted">
              {sp.lang}/{sp.name}
              {shown ? ` · ${t('landing.files', { n: shown.files })}` : ''}
            </span>
          </div>
          <div className="code-body" ref={code}>
            <div className="square" ref={square} aria-hidden="true">
              <SetSquare />
              <span className="scan" />
            </div>
            {shown && <Code key={data.doneKey} lines={shown.lines} />}
          </div>
        </div>
        <div className="stage-pane">
          <div className="pane-head stage-head">
            <div className="chips" role="radiogroup" aria-label={t('landing.chips')} onKeyDown={onChipsKey}>
              {HERO.map((h, i) => (
                <button
                  key={h.lang}
                  type="button"
                  role="radio"
                  aria-checked={i === pick}
                  tabIndex={i === pick ? 0 : -1}
                  className="chip"
                  onClick={() => choose(i)}
                >
                  {t(`lang.${h.lang}` as Key)}
                  <span className="chip-sub">{t(`kind.${h.kind}` as Key)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="icon sm"
              aria-label={t('landing.replay')}
              title={t('landing.replay')}
              onClick={() => setReplay((r) => r + 1)}
              disabled={!scene}
            >
              <Replay size={18} />
            </button>
          </div>
          <div className="stage" ref={stage}>
            {scene && k > 0 ? (
              <div
                className="sheet"
                style={{ width: scene.width * k, height: scene.height * k, background: scene.background }}
              >
                <Canvas
                  key={data.doneKey}
                  scene={scene}
                  focus={hover}
                  title={`${t(`kind.${sp.kind}` as Key)} · ${sp.name}`}
                  viewBox={`0 0 ${scene.width} ${scene.height}`}
                  svgRef={(el) => {
                    svg.current = el;
                  }}
                  onFocus={setHover}
                  onPick={() => undefined}
                />
              </div>
            ) : (
              <p className="muted mono small">{t('landing.preparing')}</p>
            )}
            <a className="open" href={formatRoute({ page: 'editor', project: refOf(sp), kind: sp.kind })}>
              {t('landing.open')}
              <ArrowRight size={16} />
            </a>
          </div>
          <p className={`evidence${evidence ? ' on' : ''}`} aria-live="polite">
            {evidence ?? t('landing.stage.hint')}
          </p>
        </div>
      </div>

      <div className="flights" ref={layer} aria-hidden="true" />
    </section>
  );
}

function Code({ lines }: { lines: Line[] }) {
  return (
    <pre className="code">
      {lines.map((l, i) => {
        if (l.kind !== 'code')
          return (
            <span key={i} className={`ln-${l.kind}`} data-line="">
              <span className="no" />
              {l.text}
            </span>
          );
        const parts: ReactNode[] = [];
        let at = 0;
        l.tokens.forEach((tk, j) => {
          if (tk.from < at) return;
          parts.push(l.text.slice(at, tk.from));
          const text = l.text.slice(tk.from, tk.to);
          parts.push(
            <span
              key={j}
              className={tk.main ? 'tok main' : 'tok'}
              data-tok={tk.main ? 'main' : 'member'}
              data-node={tk.node}
              data-name={tk.main ? text : undefined}
            >
              {text}
            </span>,
          );
          at = tk.to;
        });
        parts.push(l.text.slice(at));
        return (
          <span key={i} data-line="">
            <span className="no">{l.no}</span>
            {parts}
          </span>
        );
      })}
    </pre>
  );
}

function SetSquare() {
  const ticks: ReactNode[] = [];
  for (let y = 8; y < 160; y += 8) ticks.push(<path key={`v${y}`} d={`M0 ${y}h${y % 40 === 0 ? 12 : 6}`} />);
  for (let x = 8; x < 160; x += 8) ticks.push(<path key={`h${x}`} d={`M${x} 0v${x % 40 === 0 ? 12 : 6}`} />);
  return (
    <svg width="168" height="168" viewBox="0 0 168 168">
      <path className="sq-body" d="M0 0H168L0 168Z M22 22V112L112 22Z" fillRule="evenodd" />
      <path className="sq-edge" d="M0 0H168L0 168Z M22 22V112L112 22Z" fill="none" />
      <g className="sq-ticks">{ticks}</g>
      <text x="28" y="140" className="sq-label">
        45°
      </text>
    </svg>
  );
}

function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

function Gallery() {
  const t = useT();
  const [ref, seen] = useInView<HTMLElement>();
  return (
    <section className="band" ref={ref} aria-labelledby="gal-h">
      <div className="band-head">
        <h2 id="gal-h">{t('landing.notations')}</h2>
        <p className="lede">{t('landing.gallery.sub')}</p>
      </div>
      <ul className="gallery">
        {GALLERY.map((g) => (
          <li key={`${g.name}-${g.kind}`}>
            <GalleryCard pick={g} active={seen} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GalleryCard({ pick, active }: { pick: Pick; active: boolean }) {
  const t = useT();
  const locale = useLocale();
  const thumb = useAsync(active ? `${pick.name}|${pick.kind}|${locale}` : null, async () =>
    drawDefault(await openProject(refOf(pick)), pick.kind, locale),
  );
  return (
    <a className="kind" href={formatRoute({ page: 'editor', project: refOf(pick), kind: pick.kind })}>
      <div className="thumb" aria-hidden="true">
        {thumb.value?.svg ? (
          // The markup comes from sceneToSvg, which escapes every text and attribute.
          <div className="thumb-svg" dangerouslySetInnerHTML={{ __html: thumb.value.svg }} />
        ) : (
          <span className="thumb-wait">{t('choose.counting')}</span>
        )}
      </div>
      <div className="kind-text">
        <h3>{t(`kind.${pick.kind}` as Key)}</h3>
        <p>
          {t(`notation.${pick.kind}` as Key)} · <span className="mono">{pick.name}</span>
        </p>
      </div>
    </a>
  );
}

function Evidence() {
  const t = useT();
  const locale = useLocale();
  const [ref, seen] = useInView<HTMLElement>();
  const ev = useAsync(seen ? `evidence|${locale}` : null, async () => {
    const project = await openProject({ type: 'example', lang: 'java', name: 'festival' });
    const model = await analyze(project, 'java.class', DEFAULT_FILTERS, locale);
    const edge = model.edges.find((e) => e.kind === 'composition') ?? model.edges[0]!;
    const at = edge.evidence.find((e) => e.ref)?.ref;
    const file = project.files.find((f) => f.path === at?.file);
    const src = file?.content.split(/\r?\n/) ?? [];
    const first = Math.max(1, (at?.line ?? 1) - 2);
    return {
      sentence: edgeSentence(edge, model, locale),
      at,
      lines: src.slice(first - 1, first + 4).map((text, i) => ({ no: first + i, text })),
    };
  });
  const v = ev.value;
  return (
    <section className="band split" ref={ref} aria-labelledby="ev-h">
      <div className="band-head">
        <h2 id="ev-h">{t('landing.f2.title')}</h2>
        <p className="lede">{t('landing.f2.body')}</p>
      </div>
      <figure className="evidence-card">
        <figcaption className="sentence">{v?.sentence ?? ' '}</figcaption>
        <pre className="code small-code">
          {v?.lines.map((l) => (
            <span key={l.no} className={l.no === v.at?.line ? 'hl' : undefined}>
              <span className="no">{l.no}</span>
              {l.text}
              {'\n'}
            </span>
          ))}
        </pre>
        {v?.at && (
          <p className="mono small muted">
            {t('landing.evidence.rule')} · {v.at.file}:{v.at.line}
          </p>
        )}
      </figure>
    </section>
  );
}

function Numbers() {
  const t = useT();
  const locale = useLocale();
  const bench = useAsync('bench', loadBench);
  const langs: Lang[] = ['java', 'c', 'bash', 'sql'];
  return (
    <section className="band" aria-labelledby="num-h">
      <div className="band-head">
        <h2 id="num-h">{t('landing.f3.title')}</h2>
        <p className="lede">{t('landing.f3.body')}</p>
      </div>
      <ul className="stats">
        {langs.map((l) => {
          const m = bench.value?.languages[l]?.edgesRelaxed;
          const f1 = m && typeof m === 'object' && 'f1' in m ? m.f1 : null;
          return (
            <li key={l}>
              <span className={`lang-tag lang-${l}`}>{t(`lang.${l}` as Key)}</span>
              <strong className="stat">{formatPercent(f1, locale)}</strong>
              <span className="muted small">{t('landing.stat')}</span>
            </li>
          );
        })}
      </ul>
      <p className="note">
        {t('landing.stat.note')}{' '}
        <a href="#/precisao">
          {t('landing.f3.link')} <ArrowRight size={14} />
        </a>
      </p>
    </section>
  );
}
