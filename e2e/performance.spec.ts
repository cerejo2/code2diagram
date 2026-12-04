// The performance budget (PROMPT §10): a 200-file Java project analysed and
// drawn in under 3 s, measured from the moment the files are picked to the
// class diagram on screen, in the production build.
import { expect, test } from '@playwright/test';
import { syntheticJavaProject } from '../src/bench/synthetic';

// CI runners are slower and shared; the 3 s budget is checked locally.
const BUDGET = process.env.CI ? 6000 : 3000;

test('a 200-file Java project is analysed and drawn within the budget', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const files = syntheticJavaProject(200).map((f) => ({
    name: f.path.split('/').pop()!,
    mimeType: 'text/x-java',
    buffer: Buffer.from(f.content),
  }));

  await page.goto('./#/app');
  await expect(page.getByLabel('Escolher ficheiros ou .zip')).toBeAttached();
  const t0 = Date.now();
  await page.getByLabel('Escolher ficheiros ou .zip').setInputFiles(files);
  await page.getByRole('link', { name: /^Classes/ }).click();
  await expect(page.locator('svg.dg [data-node]').first()).toBeVisible({ timeout: 20_000 });
  const ms = Date.now() - t0;
  test.info().annotations.push({ type: 'time', description: `${ms} ms` });
  console.info(`200 Java files: ${ms} ms to the class diagram`);

  // Over the node limit: one package at a time, with a way to pick another.
  await expect(page.getByRole('status').filter({ hasText: 'um pacote de cada vez' })).toBeVisible();
  await expect(page.getByLabel('Pacote')).toBeVisible();
  expect(ms).toBeLessThan(BUDGET);
  expect(errors).toEqual([]);
});
