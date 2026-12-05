// The main flows: open an example, choose a diagram, drag a node, export it
// (PROMPT §8, Phase 3), and the other exports (Phase 4): Mermaid rendered by
// Mermaid itself, a PNG at 2x, a draw.io file, and the JSON reopened by the app.
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

async function openFestivalClasses(page: Page) {
  await page.goto('./#/app');
  await page.getByRole('link', { name: /^festival/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Escolhe o diagrama' })).toBeVisible();
  const card = page.getByRole('link', { name: /^Classes/ });
  await expect(card.locator('.thumb svg')).toBeVisible();
  await card.click();
  const node = page.locator('svg.dg [data-node="class:festival.Festival"]');
  await expect(node).toBeVisible();
  return node;
}

async function exportFile(page: Page, format: RegExp) {
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar diagrama' });
  await dialog.getByRole('radio', { name: format }).click();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Descarregar' }).click();
  const file = await download;
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  return { name: file.suggestedFilename(), path: (await file.path())! };
}

test('open an example, choose a diagram, drag a node and export SVG', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const node = await openFestivalClasses(page);
  const before = (await node.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + 12);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 - 160, before.y + 140, { steps: 10 });
  await page.mouse.up();

  await expect.poll(async () => (await node.boundingBox())!.x).toBeLessThan(before.x - 100);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeEnabled();

  const file = await exportFile(page, /^SVG/);
  expect(file.name).toBe('festival-java-class.svg');
  const svg = await readFile(file.path, 'utf8');
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg).toContain('data-node="class:festival.Festival"');

  expect(errors).toEqual([]);
});

test('exports Mermaid that Mermaid renders, a 2x PNG, draw.io, and JSON the app reopens', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openFestivalClasses(page);

  // Mermaid: rendered by the real library in a blank page.
  const mmd = await exportFile(page, /^Mermaid/);
  expect(mmd.name).toBe('festival-java-class.mmd');
  const text = await readFile(mmd.path, 'utf8');
  const blank = await context.newPage();
  await blank.setContent('<!doctype html><html><body></body></html>');
  await blank.addScriptTag({ path: require.resolve('mermaid/dist/mermaid.min.js') });
  const rendered = await blank.evaluate(async (src) => {
    const m = (
      window as unknown as {
        mermaid: { initialize(o: object): void; render(id: string, t: string): Promise<{ svg: string }> };
      }
    ).mermaid;
    m.initialize({ startOnLoad: false });
    return (await m.render('festival', src)).svg;
  }, text);
  expect(rendered).toContain('<svg');
  expect(rendered).toContain('Festival');
  await blank.close();

  // PNG at 2x: a real PNG, twice the drawing's width.
  const width = Number(await page.locator('svg.dg rect.sheet').getAttribute('width'));
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar diagrama' });
  await dialog.getByRole('radio', { name: /^PNG/ }).click();
  await dialog.getByRole('radio', { name: '2×', exact: true }).click();
  const pngDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Descarregar' }).click();
  const png = await readFile((await (await pngDownload).path())!);
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(Math.round(width * 2));

  // draw.io
  const drawio = await exportFile(page, /^draw\.io/);
  expect(drawio.name).toBe('festival-java-class.drawio');
  expect(await readFile(drawio.path, 'utf8')).toContain('<mxfile');

  // JSON, reopened through the input screen.
  const json = await exportFile(page, /^Code2Diagram/);
  expect(json.name).toBe('festival-java-class.code2diagram.json');
  await page.goto('./#/app');
  // Downloads are saved under a temporary name; give the file its real one.
  await page.getByLabel('Escolher ficheiros ou .zip').setInputFiles({
    name: json.name,
    mimeType: 'application/json',
    buffer: await readFile(json.path),
  });
  await expect(page.locator('svg.dg [data-node="class:festival.Festival"]')).toBeVisible();
  await expect(page).toHaveURL(/#\/projeto\/[^/]+\/java\.class/);

  expect(errors).toEqual([]);
});

test('switches the interface to English', async ({ page }) => {
  await page.goto('./#/app');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'What code shall we draw?' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
