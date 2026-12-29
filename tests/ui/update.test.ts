import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Page } from '@playwright/test';
import { expect, test } from './kilo';

/** A new version arrives while the app is in use: it takes over in a quiet moment, never under the fingers. */

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};
let server: Server;
let version = 1;
const url = () => `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

test.use({ serviceWorkers: 'allow' });
test.beforeEach(async () => {
  version = 1;
  server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
    const file = join('dist', path.endsWith('/') ? `${path}index.html` : path);
    if (!existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    response.end(path === '/sw.js' ? `${readFileSync(file, 'utf8')}\n// version ${version}` : readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
test.afterEach(() => void server.close());

/** To another app and back. Coming back is also when Kilo asks for a new version. */
const show = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
const samePage = (page: Page) => page.evaluate(() => 'mark' in window);
const isWaiting = (page: Page) =>
  page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));

async function newVersionWaits(page: Page) {
  await page.goto(url());
  await page.getByRole('button', { name: 'Plan vorschlagen' }).click();
  await page.getByRole('button', { name: 'Plan nutzen' }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    (window as { mark?: number }).mark = 1;
  });
  version = 2;
  await show(page, 'visible');
  await expect.poll(() => isWaiting(page)).toBe(true);
}

test('typing goes on, the new version comes once the app is put away', async ({ page }) => {
  await newVersionWaits(page);
  await page.getByRole('button', { name: /^Plan$/ }).click();
  await page.getByRole('button', { name: 'Plan wechseln' }).click();
  await page.getByRole('button', { name: 'Neuen Plan erstellen' }).click();
  await page.getByLabel('Name').fill('Winter');
  await show(page, 'hidden'); // looks something up in another app, the sheet stays open
  await page.waitForTimeout(1000);
  expect(await samePage(page)).toBe(true);
  await show(page, 'visible');
  await expect(page.getByLabel('Name')).toHaveValue('Winter');

  await page.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(1000);
  expect(await samePage(page)).toBe(true);
  await show(page, 'hidden');
  await expect.poll(() => samePage(page).catch(() => true)).toBe(false);
  await expect.poll(() => isWaiting(page)).toBe(false);
});

test('a workout is never interrupted, not even with the screen off', async ({ page }) => {
  await newVersionWaits(page);
  await page.getByRole('button', { name: /^(Training starten|Heute schon machen)/ }).first().click();
  await expect(page.getByRole('button', { name: /Alle Übungen ansehen$/ }).first()).toBeVisible();
  await show(page, 'hidden');
  await page.waitForTimeout(1500);
  expect(await samePage(page)).toBe(true);
  expect(await isWaiting(page)).toBe(true);
});
