// Every public fixture analysed with every diagram kind of its language, for the exporter tests.
import { analyzerFor } from '../../analyzers';
import { loadFixtures } from '../../bench/fixtures';
import type { DiagramModel } from '../../model/types';

export interface Case {
  tag: string;
  model: DiagramModel;
}

export async function allCases(): Promise<Case[]> {
  const out: Case[] = [];
  for (const f of await loadFixtures({ includePrivate: false })) {
    const a = analyzerFor(f.lang);
    for (const kind of a.kinds) {
      const model = await a.analyze(f.files, kind);
      if (model.nodes.length) out.push({ tag: `${f.lang}/${f.name} ${kind}`, model });
    }
  }
  return out;
}
