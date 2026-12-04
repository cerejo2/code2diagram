// SVG → PNG through a canvas, at 1x, 2x or 4x. Browsers cap canvas size, so a
// very large diagram is drawn at the largest scale that fits and says so.
const MAX_SIDE = 16384;
const MAX_AREA = 120_000_000;

/** The scale actually used for a drawing of this size (never above the one asked for). */
export function fitScale(width: number, height: number, scale: number): number {
  const bySide = MAX_SIDE / Math.max(width, height);
  const byArea = Math.sqrt(MAX_AREA / (width * height));
  return Math.max(0.25, Math.min(scale, bySide, byArea));
}

export async function svgToPng(svg: string, width: number, height: number, scale: number): Promise<Blob> {
  const k = fitScale(width, height, scale);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * k);
    canvas.height = Math.round(height * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
