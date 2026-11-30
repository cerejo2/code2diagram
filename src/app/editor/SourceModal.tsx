// The source file behind an element, a link or a diagnostic, scrolled to the line.
import { useEffect, useRef } from 'react';
import { useT } from '../../i18n';
import type { SourceFile, SourceRef } from '../../model/types';
import { Close } from '../ui/icons';

export function SourceModal({ files, at, onClose }: { files: SourceFile[]; at: SourceRef; onClose(): void }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const file = files.find((f) => f.path === at.file) ?? files.find((f) => f.path.endsWith(at.file));
  const end = at.endLine ?? at.line;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.querySelector('.hl')?.scrollIntoView({ block: 'center' });
  }, []);

  return (
    <dialog
      ref={dialog}
      className="source"
      aria-labelledby="source-h"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
    >
      <header>
        <h2 id="source-h">
          {t('source.title', { file: at.file })} <span className="muted">· {t('source.line', { n: at.line })}</span>
        </h2>
        <button type="button" className="icon" aria-label={t('ui.close')} onClick={() => dialog.current?.close()}>
          <Close />
        </button>
      </header>
      <pre tabIndex={0}>
        {(file?.content ?? '').split('\n').map((l, i) => {
          const n = i + 1;
          return (
            <span key={n} className={n >= at.line && n <= end ? 'hl' : undefined}>
              <span className="ln" aria-hidden="true">
                {n}
              </span>
              {l || ' '}
              {'\n'}
            </span>
          );
        })}
      </pre>
    </dialog>
  );
}
