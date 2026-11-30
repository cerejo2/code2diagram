// Messages between the app and the engine worker. Everything here is plain
// data (structured-clone safe): files, models and layouts, never functions.
import type { AnalyzeOptions } from '../analyzers/types';
import type { Layout } from '../layout/types';
import type { DiagramKind, DiagramModel, Lang, SourceFile } from '../model/types';
import type { Locale } from '../render/notations/nodes';
import type { ThemeId } from '../render/themes';

export type Request =
  | { type: 'load'; project: string; files: SourceFile[] }
  | { type: 'analyze'; project: string; lang: Lang; kind: DiagramKind; opts?: AnalyzeOptions }
  | { type: 'layout'; model: DiagramModel; theme: ThemeId; locale: Locale };

export type Result<R extends Request> = R extends { type: 'load' }
  ? { files: number }
  : R extends { type: 'analyze' }
    ? DiagramModel
    : R extends { type: 'layout' }
      ? Layout[]
      : never;

export type Envelope = { id: number; req: Request };
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };
