// The export dialog: pick a format, see the text formats before saving, then
// download or copy. The exporters are loaded when the dialog opens.
import { useEffect, useRef, useState } from 'react';
import { useT, type Key } from '../../i18n';
import type { ExportContext, Exported, Format } from '../../export';
import { Check, Close, Copy, Download } from '../ui/icons';

const FORMATS: Format[] = ['svg', 'png', 'drawio', 'plantuml', 'mermaid', 'json'];
const SCALES = [1, 2, 4];
const PREF = 'code2diagram.export';

interface Prefs {
  format: Format;
  scale: number;
  transparent: boolean;
}

function loadPrefs(): Prefs {
  const base: Prefs = { format: 'svg', scale: 2, transparent: false };
  try {
    const raw = JSON.parse(localStorage.getItem(PREF) ?? '{}') as Partial<Prefs>;
    return {
      format: FORMATS.includes(raw.format as Format) ? (raw.format as Format) : base.format,
      scale: SCALES.includes(raw.scale ?? 0) ? raw.scale! : base.scale,
      transparent: !!raw.transparent,
    };
  } catch {
    return base;
  }
}

function download(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const exporters = () => import('../../export');

export function ExportDialog({ context, onClose }: { context: () => ExportContext; onClose(): void }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [prefs, setPrefs] = useState(loadPrefs);
  const [preview, setPreview] = useState<{ key: string; text?: string } | null>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const ctxRef = useRef(context);
  const { format, scale, transparent } = prefs;
  const text = format !== 'png';
  const key = `${format}|${transparent}`;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PREF, JSON.stringify(prefs));
    } catch {
      /* storage blocked */
    }
  }, [prefs]);

  // The text formats are shown before they are saved.
  useEffect(() => {
    if (!text) return;
    let live = true;
    void exporters()
      .then((m) => m.exportAs(format, ctxRef.current(), { transparent }))
      .then((r) => live && setPreview({ key, text: r.text }))
      .catch(() => live && setPreview({ key }));
    return () => {
      live = false;
    };
  }, [format, transparent, text, key]);

  const set = (p: Partial<Prefs>) => {
    setPrefs((x) => ({ ...x, ...p }));
    setStatus(null);
  };

  const run = async (): Promise<Exported> => {
    const m = await exporters();
    return m.exportAs(format, ctxRef.current(), { scale, transparent });
  };

  const onDownload = async () => {
    setBusy(true);
    try {
      const r = await run();
      download(r.blob, r.filename);
      setStatus({
        kind: 'ok',
        text:
          r.scale !== undefined && r.scale < scale
            ? t('export.scaled', { file: r.filename, k: Math.round(r.scale * 100) / 100 })
            : t('export.saved', { file: r.filename }),
      });
    } catch {
      setStatus({ kind: 'error', text: t('export.failed') });
    } finally {
      setBusy(false);
    }
  };

  const canCopyImage = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;
  const onCopy = async () => {
    setBusy(true);
    try {
      if (text) await navigator.clipboard.writeText((await run()).text ?? '');
      // The promise goes into the ClipboardItem at once, so Safari keeps the user gesture.
      else await navigator.clipboard.write([new ClipboardItem({ 'image/png': run().then((r) => r.blob) })]);
      setStatus({ kind: 'ok', text: t('export.copied') });
    } catch {
      setStatus({ kind: 'error', text: t('export.copyFailed') });
    } finally {
      setBusy(false);
    }
  };

  const shown = preview?.key === key ? preview : null;

  return (
    <dialog
      ref={dialog}
      className="export"
      aria-labelledby="export-h"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
    >
      <header>
        <h2 id="export-h">{t('export.title')}</h2>
        <button type="button" className="icon" aria-label={t('ui.close')} onClick={() => dialog.current?.close()}>
          <Close />
        </button>
      </header>
      <div className="export-body">
        <div className="formats" role="radiogroup" aria-label={t('export.format')}>
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={format === f}
              className="format"
              onClick={() => set({ format: f })}
            >
              <span className="format-name">{t(`export.f.${f}` as Key)}</span>
              <span className="format-desc">{t(`export.d.${f}` as Key)}</span>
            </button>
          ))}
        </div>
        <div className="export-side">
          <p className="format-help muted small">{t(`export.d.${format}` as Key)}</p>
          {(format === 'svg' || format === 'png') && (
            <div className="export-opts">
              {format === 'png' && (
                <div className="segmented" role="radiogroup" aria-label={t('export.scale')}>
                  {SCALES.map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={scale === k}
                      onClick={() => set({ scale: k })}
                    >
                      {k}×
                    </button>
                  ))}
                </div>
              )}
              <label className="check">
                <input type="checkbox" checked={transparent} onChange={(e) => set({ transparent: e.target.checked })} />
                {t('export.transparent')}
              </label>
            </div>
          )}
          {text ? (
            <pre className="export-preview" tabIndex={0} aria-label={t('export.preview')} aria-busy={!shown}>
              {shown ? (shown.text ?? t('export.failed')).slice(0, 20000) : t('ui.loading')}
            </pre>
          ) : (
            <p className="muted small export-note">{t('export.pngNote')}</p>
          )}
        </div>
      </div>
      <footer>
        <p className={`export-status ${status?.kind ?? ''}`} role="status">
          {status?.kind === 'ok' && <Check size={16} />}
          {status?.text}
        </p>
        <button type="button" className="btn" onClick={() => void onCopy()} disabled={busy || (!text && !canCopyImage)}>
          <Copy size={18} />
          {t('export.copy')}
        </button>
        <button type="button" className="btn primary" onClick={() => void onDownload()} disabled={busy}>
          <Download size={18} />
          {t('export.download')}
        </button>
      </footer>
    </dialog>
  );
}
