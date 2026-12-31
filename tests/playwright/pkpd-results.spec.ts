import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import JSZip from 'jszip';

test('PK output follows the generated schedule across tab changes and ZIP export', async ({ page }) => {
  await page.goto(process.env.URL || 'http://127.0.0.1:4173/bngplayground/');
  const openPK = async () => {
    await page.getByRole('button', { name: 'Analysis options' }).click();
    await page.getByText('💊 PK/PD Framework', { exact: true }).click();
  };
  const generate = page.getByRole('button', { name: 'Generate Model' });
  const dose = page.getByLabel('Dose (mg)');
  const exportPK = page.getByRole('button', { name: 'Export PK/PD analysis' });
  await expect(page.getByRole('button', { name: 'Export Time Courses' })).toBeVisible();
  await openPK();
  await expect(page.getByText(/don’t match a PK model/)).toBeVisible();
  await expect(exportPK).toHaveCount(0);
  await generate.click();
  await expect(page.getByText('Cmax', { exact: true })).toBeVisible();
  await dose.fill('250');
  await expect(exportPK).toHaveCount(0);
  await expect(page.getByText('Cmax', { exact: true })).toHaveCount(0);

  await page.getByText('QD × 7').click();
  await generate.click();
  await expect(exportPK).toBeVisible();
  await page.getByText('📈 Time Courses', { exact: true }).click();
  await openPK();
  await expect(dose).toHaveValue('250');
  await expect(page.getByText('7 dose(s)', { exact: true })).toBeVisible();
  await expect(page.getByText(/Single-dose metrics/)).toBeVisible();
  await exportPK.click();
  await page.getByText('Full result', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export full result' }).click();
  const archive = await JSZip.loadAsync(await readFile(await (await download).path()));
  const result = JSON.parse(await archive.file(/data\/pkpd-result\.json$/)[0].async('string'));
  expect(result.dose).toBe(250);
  expect(result.dosingEvents).toEqual(Array.from({ length: 7 }, (_, i) => ({ time: 24 * i, amount: 250 })));
  expect(result.pkMetrics).toBeNull();
  expect(result.simulation.data.at(-1).time).toBe(192);
});
