// The diagram as tables: every element with its members and origin, every
// link as a sentence. Same information as the drawing, for screen readers,
// for checking, and for copying into a report.
import { useT } from '../../i18n';
import type { DiagramModel, Member, SourceRef } from '../../model/types';
import type { Scene } from '../../render/scene';

const member = (m: Member) =>
  `${m.visibility ?? ''}${m.name}${m.params ? `(${m.params.map((p) => p.type ?? p.name).join(', ')})` : ''}${
    m.type || m.returns ? `: ${m.type ?? m.returns}` : ''
  }`;

export function TableView({
  model,
  scene,
  onSource,
}: {
  model: DiagramModel;
  scene: Scene;
  onSource?(ref: SourceRef): void;
}) {
  const t = useT();
  const shown = new Set(scene.nodes.map((n) => n.id));
  const aria = new Map(scene.nodes.map((n) => [n.id, n.aria]));
  return (
    <div className="table-view">
      <table>
        <caption>{t('table.elements')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('table.element')}</th>
            <th scope="col">{t('table.members')}</th>
            <th scope="col">{t('table.source')}</th>
          </tr>
        </thead>
        <tbody>
          {model.nodes
            .filter((n) => shown.has(n.id))
            .map((n) => {
              const ref = n.ref ?? n.evidence?.find((e) => e.ref)?.ref;
              const members = [...(n.attributes ?? []), ...(n.operations ?? [])];
              return (
                <tr key={n.id}>
                  <th scope="row">{aria.get(n.id)}</th>
                  <td className="mono">
                    {members.length ? members.map((m, i) => <div key={i}>{member(m)}</div>) : '—'}
                  </td>
                  <td>
                    {ref && onSource ? (
                      <button type="button" className="link mono" onClick={() => onSource(ref)}>
                        {ref.file}:{ref.line}
                      </button>
                    ) : ref ? (
                      <span className="mono">
                        {ref.file}:{ref.line}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      {scene.edges.length > 0 && (
        <table>
          <caption>{t('table.relations')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('table.sentence')}</th>
            </tr>
          </thead>
          <tbody>
            {scene.edges.map((e) => (
              <tr key={e.id}>
                <td>{e.sentence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
