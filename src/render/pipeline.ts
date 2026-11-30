// Model → layouts → scene in one call, for Node scripts and tests (the app
// splits these between the worker and the main thread).
import { layoutCandidates } from '../layout/candidates';
import type { DiagramModel } from '../model/types';
import { buildScene, prepareLayout } from './index';
import type { Locale } from './notations/nodes';
import type { ThemeId } from './themes';

export async function layoutAndScene(model: DiagramModel, themeId: ThemeId, locale: Locale = 'pt') {
  const prepared = prepareLayout(model, themeId, locale);
  const layouts = await layoutCandidates(prepared.input);
  return { prepared, layouts, scene: buildScene(prepared, layouts[0]!) };
}
