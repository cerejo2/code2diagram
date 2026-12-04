// Web fonts embedded in exported SVG and PNG. An SVG opened as an image (and
// so the one drawn onto the PNG canvas) cannot reach the page's web fonts, so
// the faces the scene uses travel inside it as data URLs. System fonts
// (Segoe UI, Helvetica) are left to the reader's machine.
import type { Scene } from '../render/scene';

interface Face {
  family: string;
  weight: number;
  url: () => Promise<string>;
}

// Latin subset only: it covers Portuguese and English.
const FACES: Face[] = [
  {
    family: 'JetBrains Mono',
    weight: 400,
    url: async () =>
      (await import('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url')).default,
  },
  {
    family: 'JetBrains Mono',
    weight: 500,
    url: async () =>
      (await import('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2?url')).default,
  },
  {
    family: 'JetBrains Mono',
    weight: 700,
    url: async () =>
      (await import('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?url')).default,
  },
  {
    family: 'Patrick Hand',
    weight: 400,
    url: async () => (await import('@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2?url')).default,
  },
];

/** Families and weights of the scene's text that are web fonts. */
function wanted(scene: Scene): Face[] {
  const used = new Set<string>();
  for (const p of [...scene.nodes.flatMap((n) => n.text), ...scene.edges.flatMap((e) => e.labels)]) {
    if (p.t !== 'text') continue;
    const stack = p.family === 'mono' ? scene.monoFamily : scene.fontFamily;
    const weight = (p.weight ?? 400) >= 600 ? 700 : (p.weight ?? 400) >= 500 ? 500 : 400;
    for (const f of FACES)
      if (stack.includes(f.family)) used.add(`${f.family}|${f.family === 'Patrick Hand' ? 400 : weight}`);
  }
  return FACES.filter((f) => used.has(`${f.family}|${f.weight}`));
}

async function dataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const cache = new Map<Face, Promise<string>>();

/** @font-face rules for the web fonts the scene uses, with the font files inlined. */
export async function fontCss(scene: Scene): Promise<string> {
  const rules = await Promise.all(
    wanted(scene).map(async (f) => {
      let src = cache.get(f);
      if (!src) {
        src = f.url().then(dataUrl);
        cache.set(f, src);
      }
      return `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:normal;src:url(${await src}) format('woff2')}`;
    }),
  );
  return rules.join('');
}
