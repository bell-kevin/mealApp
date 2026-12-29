import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, test } from '@playwright/test';
import { addPhotos, card, open, photosShown, PRINTED, shoot, withExamples } from './helpers.ts';

test('a recipe and its photo are still there after the browser was closed', async ({ playwright, browserName, baseURL }) => {
  const folder = await mkdtemp(join(tmpdir(), 'drawer-'));
  try {
    const first = await playwright[browserName].launchPersistentContext(folder);
    const page = first.pages()[0] ?? (await first.newPage());
    await page.goto(baseURL!);
    await addPhotos(page, PRINTED);
    await page.getByRole('button', { name: 'Just keep the photo' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Kept');
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { name: 'Kept' })).toBeVisible();
    await first.close();

    const second = await playwright[browserName].launchPersistentContext(folder);
    const again = second.pages()[0] ?? (await second.newPage());
    await again.goto(baseURL!);
    await photosShown(again, 1);
    await card(again, 'Kept').click();
    await photosShown(again, 1);
    await second.close();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('a backup brings everything back in a clean browser', async ({ page, browser, baseURL }, info) => {
  await withExamples(page);
  await addPhotos(page, PRINTED);
  await page.getByRole('button', { name: 'Just keep the photo' }).click();
  await page.getByLabel('Name', { exact: true }).fill('With a photo');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'With a photo' })).toBeVisible();
  await page.goto('./#/backup');
  await expect(page.getByText('4 recipes and 1 photo')).toBeVisible();
  const coming = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const file = await coming;
  expect(file.suggestedFilename()).toMatch(/^Recipe[ _]Drawer[ _]\d{4}-\d\d-\d\d\.zip$/);
  const path = info.outputPath('backup.zip');
  await file.saveAs(path);
  await expect(page.getByText(/Your backup is in this device’s downloads/)).toBeVisible();
  await shoot(page, info, 'backup');

  const clean = await (await browser.newContext()).newPage();
  await clean.goto(`${baseURL}#/backup`);
  await clean.getByLabel('Choose a backup file').setInputFiles('package.json');
  await expect(clean.getByText('That file isn’t a Recipe Drawer backup')).toBeVisible();
  await clean.getByLabel('Choose a backup file').setInputFiles(path);
  await expect(clean.getByText('4 recipes added.')).toBeVisible();
  await clean.getByLabel('Choose a backup file').setInputFiles(path);
  await expect(clean.getByText('4 already here.')).toBeVisible();
  await clean.goto(baseURL!);
  await clean.reload();
  await card(clean, 'With a photo').click();
  await photosShown(clean, 1);
  await clean.context().close();
});

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

/** The built site in a folder, which can lose its connection, publish a newer version or move. */
async function site(folder = 'recipe-drawer') {
  let version = '';
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url!, 'http://x');
    const path = pathname.replace(`/${folder}/`, '') || 'index.html';
    try {
      if (!pathname.startsWith(`/${folder}/`)) throw new Error('not here');
      let body: Buffer | string = await readFile(`dist/${path}`);
      if (path === 'sw.js') body = body.toString().replace(/const VERSION = '(\w+)'/, `const VERSION = '$1${version}'`);
      if (path === 'index.html') body = body.toString().replace('</body>', `<i id="v" hidden>${version}</i></body>`);
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end('Nothing here');
    }
  });
  await new Promise<void>((r) => server.listen(0, r));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/${folder}/`,
    move: (to: string) => (folder = to),
    publish: (v: string) => (version = v),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
const inControl = async (page: import('@playwright/test').Page) => page.waitForFunction(() => navigator.serviceWorker.ready.then(() => Boolean(navigator.serviceWorker.controller)));

test('with no signal it opens, and a photo can still be read', async ({ page }) => {
  test.setTimeout(150_000);
  const s = await site();
  await page.goto(s.url);
  await inControl(page);
  await addPhotos(page, PRINTED);
  await page.getByRole('button', { name: 'Read the words' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click({ timeout: 100_000 });
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'Buttermilk Pancakes' })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('drawer-reader')).keys()).length)).toBe(3);
  s.close(); // From here on there is no site to reach.
  await page.goto(s.url);
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  await addPhotos(page, 'browser-tests/photos/written.jpg');
  await expect(page.getByRole('heading', { name: 'Compare with your photo' })).toBeVisible({ timeout: 100_000 });
});

test('a newer version waits for a tap and keeps the recipes', async ({ page }) => {
  const s = await site();
  await page.goto(s.url);
  await inControl(page);
  await page.getByRole('button', { name: 'Look around with three examples' }).click();
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  s.publish('next');
  await page.waitForTimeout(4100);
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()));
  await page.getByRole('button', { name: 'Use it now' }).click();
  await expect(page.locator('#v')).toHaveText('next');
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  s.close();
});

test('recipes from the old address are at the new one, and the old copy lets go', async ({ page }) => {
  const s = await site('mealApp');
  await page.goto(s.url);
  await inControl(page);
  await page.getByRole('button', { name: 'Look around with three examples' }).click();
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  s.move('recipe-drawer');
  await page.reload(); // Still opens there, from the offline copy.
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  await page.goto(s.url.replace('mealApp', 'recipe-drawer'));
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  await inControl(page);
  await page.goto(s.url);
  await expect(page.getByText('Nothing here')).toBeVisible();
  await page.goto(s.url.replace('mealApp', 'recipe-drawer'));
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  s.close();
});

test('a photo shared from another app arrives', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Only Android hands shared photos to a website');
  const s = await site();
  await page.goto(s.url);
  await inControl(page);
  const photo = (await readFile(PRINTED)).toString('base64');
  await page.evaluate((data) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.enctype = 'multipart/form-data';
    form.action = './share';
    const input = document.createElement('input');
    input.type = 'file';
    input.name = 'photos';
    const files = new DataTransfer();
    files.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'card.jpg', { type: 'image/jpeg' }));
    input.files = files.files;
    form.append(input);
    document.body.append(form);
    form.submit();
  }, photo);
  await expect(page.getByRole('heading', { name: 'Read the words, too?' })).toBeVisible();
  s.close();
});

test('photos nobody uses are cleared after a day, and the others stay', async ({ page }) => {
  const photos = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('recipe-drawer');
          open.onsuccess = () => {
            const count = open.result.transaction('photos').objectStore('photos').count();
            count.onsuccess = () => (open.result.close(), resolve(count.result));
          };
        })
    );
  await page.clock.install({ time: new Date('2026-12-29T10:00:00-07:00') });
  await open(page);
  for (const name of ['Keep me', 'Delete me']) {
    await addPhotos(page, PRINTED);
    await page.getByRole('button', { name: 'Just keep the photo' }).click();
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    if (name === 'Keep me') await page.getByRole('button', { name: 'Back', exact: true }).click();
  }
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.reload();
  await expect(card(page, 'Keep me')).toBeVisible();
  expect(await photos()).toBe(2);
  await page.clock.setSystemTime(new Date('2026-12-30T12:00:00-07:00'));
  await page.reload();
  await expect.poll(photos).toBe(1);
  await card(page, 'Keep me').click();
  await photosShown(page, 1);
});

test('a browser that keeps nothing says so', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: { open: () => { throw new Error('no'); } } }));
  await open(page);
  await expect(page.getByText('This browser isn’t keeping anything.')).toBeVisible();
});
