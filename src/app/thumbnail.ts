// A diagram drawn once by the engine with the default theme and no edits:
// the thumbnails of the choice screen and of the landing page.
import type { DiagramKind } from '../model/types';
import { buildScene, prepareLayout } from '../render';
import type { Locale } from '../render/notations/nodes';
import type { Scene } from '../render/scene';
import { sceneToSvg } from '../render/svg';
import { defaultTheme } from '../render/themes';
import { DEFAULT_FILTERS } from './state/edits';
import { analyze, layoutsFor, type Project } from './state/project';

export interface Drawn {
  scene?: Scene;
  svg: string | null;
  nodes: number;
  edges: number;
  warnings: number;
}

export async function drawDefault(project: Project, kind: DiagramKind, locale: Locale): Promise<Drawn> {
  const model = await analyze(project, kind, DEFAULT_FILTERS, locale);
  const theme = defaultTheme(kind);
  const ls = await layoutsFor(`${project.id}|${kind}|base`, model, theme, locale);
  const scene = ls[0] ? buildScene(prepareLayout(model, theme, locale), ls[0]) : undefined;
  return {
    scene,
    svg: scene ? sceneToSvg(scene) : null,
    nodes: model.nodes.length,
    edges: model.edges.length,
    warnings: model.diagnostics.filter((d) => d.level !== 'info').length,
  };
}
