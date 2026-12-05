// Every export format behind one call. The editor loads this module only when
// the export dialog opens, so none of it weighs on the first page load.
import type { Edits } from '../app/state/edits';
import type { Layout } from '../layout/types';
import type { DiagramKind, DiagramModel } from '../model/types';
import type { Scene } from '../render/scene';
import { sceneToSvg } from '../render/svg';
import type { Theme } from '../render/themes';
import { toDrawio } from './drawio';
import { fontCss } from './fonts';
import { toJson } from './json';
import { toMermaid } from './mermaid';
import { toPlantUml } from './plantuml';
import { fitScale, svgToPng } from './png';

export const FORMATS = ['svg', 'png', 'drawio', 'plantuml', 'mermaid', 'json'] as const;
export type Format = (typeof FORMATS)[number];

/** Formats whose result is text the user can read and copy. */
export const TEXT_FORMATS: ReadonlySet<Format> = new Set(['svg', 'drawio', 'plantuml', 'mermaid', 'json']);

export interface ExportContext {
  /** Project name, for file names. */
  name: string;
  kind: DiagramKind;
  title: string;
  /** The model as drawn (edits applied). */
  model: DiagramModel;
  /** The model as analysed, for the reopenable JSON. */
  original: DiagramModel;
  edits: Edits;
  theme: Theme;
  layout: Layout;
  scene: Scene;
}

export interface ExportOptions {
  scale?: number;
  transparent?: boolean;
}

export interface Exported {
  blob: Blob;
  filename: string;
  /** Present for text formats. */
  text?: string;
  /** PNG: the scale actually used (lower than asked for when the drawing is huge). */
  scale?: number;
}

const EXT: Record<Format, string> = {
  svg: 'svg',
  png: 'png',
  drawio: 'drawio',
  plantuml: 'puml',
  mermaid: 'mmd',
  json: 'code2diagram.json',
};

const MIME: Record<Format, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
  drawio: 'application/xml',
  plantuml: 'text/plain',
  mermaid: 'text/plain',
  json: 'application/json',
};

export const fileBase = (name: string, kind: DiagramKind) =>
  `${name.replace(/[^\w.-]+/g, '-')}-${kind.replace('.', '-')}`;

export async function exportAs(format: Format, ctx: ExportContext, opts: ExportOptions = {}): Promise<Exported> {
  const filename = `${fileBase(ctx.name, ctx.kind)}.${EXT[format]}`;
  const notes = ctx.edits.notes;
  const text = async (): Promise<string> => {
    switch (format) {
      case 'svg':
        return sceneToSvg(ctx.scene, ctx.title, { transparent: opts.transparent, css: await fontCss(ctx.scene) });
      case 'drawio':
        return toDrawio({
          model: ctx.model,
          layout: ctx.layout,
          scene: ctx.scene,
          theme: ctx.theme,
          title: ctx.title,
          notes,
        });
      case 'plantuml':
        return toPlantUml({ model: ctx.model, title: ctx.title, notes });
      case 'mermaid':
        return toMermaid({ model: ctx.model, title: ctx.title, notes });
      case 'json':
        return toJson({
          name: ctx.name,
          model: ctx.original,
          edits: ctx.edits,
          theme: ctx.theme.id,
          boxes: Object.fromEntries(ctx.scene.nodes.map((n) => [n.id, n.box])),
        });
      default:
        return '';
    }
  };
  if (format === 'png') {
    const scale = opts.scale ?? 2;
    const svg = sceneToSvg(ctx.scene, ctx.title, { transparent: opts.transparent, css: await fontCss(ctx.scene) });
    const blob = await svgToPng(svg, ctx.scene.width, ctx.scene.height, scale);
    return { blob, filename, scale: fitScale(ctx.scene.width, ctx.scene.height, scale) };
  }
  const t = await text();
  return { blob: new Blob([t], { type: `${MIME[format]};charset=utf-8` }), filename, text: t };
}
