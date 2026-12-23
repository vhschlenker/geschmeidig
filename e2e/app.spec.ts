import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

interface GespeicherterZustand {
  version: number;
  verlauf: Record<string, Record<string, string[]>>;
}

async function gespeicherterZustand(page: Page): Promise<GespeicherterZustand | null> {
  return page.evaluate(() => {
    const roh = localStorage.getItem('geschmeidig.v2');
    return roh ? (JSON.parse(roh) as GespeicherterZustand) : null;
  });
}

async function heuteISO(page: Page): Promise<string> {
  return page.evaluate(() => {
    const jetzt = new Date();
    const monat = String(jetzt.getMonth() + 1).padStart(2, '0');
    const tag = String(jetzt.getDate()).padStart(2, '0');
    return `${jetzt.getFullYear()}-${monat}-${tag}`;
  });
}

test('Routine anzeigen und Slot wechseln', async ({ page }) => {
  await page.goto('/geschmeidig/');
  await expect(page.getByRole('heading', { name: /Morgens-Routine/ })).toBeVisible();
  await page.getByRole('button', { name: 'Tagsüber', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Tagsüber-Routine/ })).toBeVisible();
});

test('Player pausieren, fortsetzen und per Escape schließen', async ({ page }) => {
  await page.goto('/geschmeidig/');
  const startKnopf = page.getByRole('button', { name: '▶ Routine abspielen' });
  await startKnopf.click();
  const dialog = page.getByRole('dialog', { name: 'Übungs-Player' });
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(dialog.getByText('Pausiert', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fortsetzen', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(startKnopf).toBeFocused();
});

test('Übung ausschließen bleibt nach einem Reload erhalten', async ({ page }) => {
  await page.goto('/geschmeidig/');
  const karte = page.locator('article.karte').first();
  const name = await karte.locator('h3').textContent();
  if (!name) throw new Error('Erste Übung hat keinen Namen');
  await karte.getByRole('button', { name: 'Übung ausschließen' }).click();
  await expect(page.locator('#ausgeschlossen')).toContainText(name);
  await page.reload();
  await expect(page.locator('#ausgeschlossen')).toContainText(name);
});

test('Nur tatsächlich beendete Übungen werden registriert', async ({ page }) => {
  await page.goto('/geschmeidig/');
  const datum = await heuteISO(page);
  const startKnopf = page.getByRole('button', { name: '▶ Routine abspielen' });

  await startKnopf.click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  let zustand = await gespeicherterZustand(page);
  expect(zustand?.verlauf.morgens?.[datum] ?? []).toHaveLength(0);

  await startKnopf.click();
  await page.getByRole('button', { name: 'Nächste Übung', exact: true }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  zustand = await gespeicherterZustand(page);
  expect(zustand?.version).toBe(2);
  expect(zustand?.verlauf.morgens?.[datum]).toHaveLength(1);
});
