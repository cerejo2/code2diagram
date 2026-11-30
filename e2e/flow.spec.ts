// The main flow (PROMPT §8, Phase 3): open an example, choose a diagram,
// drag a node, export the SVG.
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('open an example, choose a diagram, drag a node and export SVG', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('./#/app');
  await page.getByRole('link', { name: /^festival/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Escolhe o diagrama' })).toBeVisible();

  // The card shows a real thumbnail before it is chosen.
  const card = page.getByRole('link', { name: /^Classes/ });
  await expect(card.locator('.thumb svg')).toBeVisible();
  await card.click();

  const node = page.locator('svg.dg [data-node="class:festival.Festival"]');
  await expect(node).toBeVisible();
  const before = (await node.boundingBox())!;

  await page.mouse.move(before.x + before.width / 2, before.y + 12);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 - 160, before.y + 140, { steps: 10 });
  await page.mouse.up();

  await expect.poll(async () => (await node.boundingBox())!.x).toBeLessThan(before.x - 100);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeEnabled();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar SVG' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('festival-java-class.svg');
  const svg = await readFile((await file.path())!, 'utf8');
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg).toContain('data-node="class:festival.Festival"');

  expect(errors).toEqual([]);
});

test('switches the interface to English', async ({ page }) => {
  await page.goto('./#/app');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'What code shall we draw?' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
