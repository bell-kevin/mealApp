# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: keeping.spec.ts >> a backup brings everything back in a clean browser
- Location: browser-tests/keeping.spec.ts:34:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('4 recipes added.')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('4 recipes added.') with timeout 10000ms
  - waiting for getByText('4 recipes added.')

```

```yaml
- banner:
  - button "Back"
  - heading "Backup and help" [level=1]
- main:
  - heading "Where your recipes are" [level=2]
  - paragraph: 4 recipes and 1 photo on this device, in this browser. They are never sent anywhere, so nobody else has a copy.
  - paragraph: Clearing this browser’s data deletes them. A backup is what brings them back.
  - paragraph: This browser hasn’t promised to keep them if the device runs low on space. Putting Recipe Drawer on your home screen usually helps.
  - heading "Save a backup" [level=2]
  - paragraph: One zip file with every recipe and photo.
  - button "Save a backup"
  - heading "Open a backup" [level=2]
  - paragraph: Adds what is in the file to what is here. A recipe you changed more recently on this device stays as it is.
  - button "Choose a backup file"
  - text: Choose a backup file
  - heading "Move to another phone" [level=2]
  - list:
    - listitem: Save a backup here.
    - listitem: Send the file to the other phone, by email, cloud drive or cable.
    - listitem: Open this page there and choose the file under Open a backup.
  - paragraph: For a single recipe, open it and tap Share, then Send a link.
  - heading "Put it on your home screen" [level=2]
  - paragraph: In Chrome, open the menu and choose Add to home screen. It opens like an app and works with no signal.
  - heading "About" [level=2]
  - paragraph:
    - text: Recipe Drawer is free and open source, with no account, no ads and no tracking. The code is on
    - link "GitHub":
      - /url: https://github.com/bell-kevin/mealApp
    - text: under the AGPL. Photos are read on your device by
    - link "PP-OCRv6":
      - /url: https://github.com/PaddlePaddle/PaddleOCR
    - text: .
  - paragraph:
    - text: Version 2.0.0.
    - link "Credits and licenses":
      - /url: ./credits.txt
- status
```

# Test source

```ts
  1   | import { createServer } from 'node:http';
  2   | import { mkdtemp, readFile, rm } from 'node:fs/promises';
  3   | import type { AddressInfo } from 'node:net';
  4   | import { tmpdir } from 'node:os';
  5   | import { extname, join } from 'node:path';
  6   | import { expect, test } from '@playwright/test';
  7   | import { addPhotos, card, open, photosShown, PRINTED, shoot, withExamples } from './helpers.ts';
  8   | 
  9   | test('a recipe and its photo are still there after the browser was closed', async ({ playwright, browserName, baseURL }) => {
  10  |   const folder = await mkdtemp(join(tmpdir(), 'drawer-'));
  11  |   try {
  12  |     const first = await playwright[browserName].launchPersistentContext(folder);
  13  |     const page = first.pages()[0] ?? (await first.newPage());
  14  |     await page.goto(baseURL!);
  15  |     await addPhotos(page, PRINTED);
  16  |     await page.getByRole('button', { name: 'Just keep the photo' }).click();
  17  |     await page.getByLabel('Name', { exact: true }).fill('Kept');
  18  |     await page.getByRole('button', { name: 'Save recipe' }).click();
  19  |     await expect(page.getByRole('heading', { name: 'Kept' })).toBeVisible();
  20  |     await first.close();
  21  | 
  22  |     const second = await playwright[browserName].launchPersistentContext(folder);
  23  |     const again = second.pages()[0] ?? (await second.newPage());
  24  |     await again.goto(baseURL!);
  25  |     await photosShown(again, 1);
  26  |     await card(again, 'Kept').click();
  27  |     await photosShown(again, 1);
  28  |     await second.close();
  29  |   } finally {
  30  |     await rm(folder, { recursive: true, force: true });
  31  |   }
  32  | });
  33  | 
  34  | test('a backup brings everything back in a clean browser', async ({ page, browser, baseURL }, info) => {
  35  |   await withExamples(page);
  36  |   await addPhotos(page, PRINTED);
  37  |   await page.getByRole('button', { name: 'Just keep the photo' }).click();
  38  |   await page.getByLabel('Name', { exact: true }).fill('With a photo');
  39  |   await page.getByRole('button', { name: 'Save recipe' }).click();
  40  |   await expect(page.getByRole('heading', { name: 'With a photo' })).toBeVisible();
  41  |   await page.goto('./#/backup');
  42  |   await expect(page.getByText('4 recipes and 1 photo')).toBeVisible();
  43  |   const coming = page.waitForEvent('download');
  44  |   await page.getByRole('button', { name: 'Save a backup' }).click();
  45  |   const file = await coming;
  46  |   expect(file.suggestedFilename()).toMatch(/^Recipe[ _]Drawer[ _]\d{4}-\d\d-\d\d\.zip$/);
  47  |   const path = info.outputPath('backup.zip');
  48  |   await file.saveAs(path);
  49  |   await expect(page.getByText(/Your backup is in this device’s downloads/)).toBeVisible();
  50  |   await shoot(page, info, 'backup');
  51  | 
  52  |   const clean = await (await browser.newContext()).newPage();
  53  |   await clean.goto(`${baseURL}#/backup`);
  54  |   await clean.getByLabel('Choose a backup file').setInputFiles('package.json');
  55  |   await expect(clean.getByText('That file isn’t a Recipe Drawer backup')).toBeVisible();
  56  |   await clean.getByLabel('Choose a backup file').setInputFiles(path);
> 57  |   await expect(clean.getByText('4 recipes added.')).toBeVisible();
      |                                                     ^ Error: expect(locator).toBeVisible() failed
  58  |   await clean.getByLabel('Choose a backup file').setInputFiles(path);
  59  |   await expect(clean.getByText('4 already here.')).toBeVisible();
  60  |   await clean.goto(baseURL!);
  61  |   await clean.reload();
  62  |   await card(clean, 'With a photo').click();
  63  |   await photosShown(clean, 1);
  64  |   await clean.context().close();
  65  | });
  66  | 
  67  | const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
  68  | 
  69  | /** The built site in a folder, which can lose its connection or publish a newer version. */
  70  | async function site() {
  71  |   let version = '';
  72  |   const server = createServer(async (req, res) => {
  73  |     const path = new URL(req.url!, 'http://x').pathname.replace('/mealApp/', '') || 'index.html';
  74  |     try {
  75  |       let body: Buffer | string = await readFile(`dist/${path}`);
  76  |       if (path === 'sw.js') body = body.toString().replace(/const VERSION = '(\w+)'/, `const VERSION = '$1${version}'`);
  77  |       if (path === 'index.html') body = body.toString().replace('</body>', `<i id="v" hidden>${version}</i></body>`);
  78  |       res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  79  |     } catch {
  80  |       res.writeHead(404).end();
  81  |     }
  82  |   });
  83  |   await new Promise<void>((r) => server.listen(0, r));
  84  |   return {
  85  |     url: `http://localhost:${(server.address() as AddressInfo).port}/mealApp/`,
  86  |     publish: (v: string) => (version = v),
  87  |     close: () => {
  88  |       server.closeAllConnections();
  89  |       server.close();
  90  |     },
  91  |   };
  92  | }
  93  | const inControl = async (page: import('@playwright/test').Page) => page.waitForFunction(() => navigator.serviceWorker.ready.then(() => Boolean(navigator.serviceWorker.controller)));
  94  | 
  95  | test('with no signal it opens, and a photo can still be read', async ({ page }) => {
  96  |   test.setTimeout(150_000);
  97  |   const s = await site();
  98  |   await page.goto(s.url);
  99  |   await inControl(page);
  100 |   await addPhotos(page, PRINTED);
  101 |   await page.getByRole('button', { name: 'Read the words' }).click();
  102 |   await page.getByRole('button', { name: 'Looks right' }).click({ timeout: 100_000 });
  103 |   await page.getByRole('button', { name: 'Save recipe' }).click();
  104 |   await expect(page.getByRole('heading', { name: 'Buttermilk Pancakes' })).toBeVisible();
  105 |   await expect.poll(() => page.evaluate(async () => (await (await caches.open('drawer-reader')).keys()).length)).toBe(3);
  106 |   s.close(); // From here on there is no site to reach.
  107 |   await page.goto(s.url);
  108 |   await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  109 |   await addPhotos(page, 'browser-tests/photos/written.jpg');
  110 |   await expect(page.getByRole('heading', { name: 'Compare with your photo' })).toBeVisible({ timeout: 100_000 });
  111 | });
  112 | 
  113 | test('a newer version waits for a tap and keeps the recipes', async ({ page }) => {
  114 |   const s = await site();
  115 |   await page.goto(s.url);
  116 |   await inControl(page);
  117 |   await page.getByRole('button', { name: 'Look around with three examples' }).click();
  118 |   await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  119 |   s.publish('next');
  120 |   await page.waitForTimeout(4100);
  121 |   await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()));
  122 |   await page.getByRole('button', { name: 'Use it now' }).click();
  123 |   await expect(page.locator('#v')).toHaveText('next');
  124 |   await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  125 |   s.close();
  126 | });
  127 | 
  128 | test('a photo shared from another app arrives', async ({ page, browserName }) => {
  129 |   test.skip(browserName === 'webkit', 'Only Android hands shared photos to a website');
  130 |   const s = await site();
  131 |   await page.goto(s.url);
  132 |   await inControl(page);
  133 |   const photo = (await readFile(PRINTED)).toString('base64');
  134 |   await page.evaluate((data) => {
  135 |     const form = document.createElement('form');
  136 |     form.method = 'POST';
  137 |     form.enctype = 'multipart/form-data';
  138 |     form.action = './share';
  139 |     const input = document.createElement('input');
  140 |     input.type = 'file';
  141 |     input.name = 'photos';
  142 |     const files = new DataTransfer();
  143 |     files.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'card.jpg', { type: 'image/jpeg' }));
  144 |     input.files = files.files;
  145 |     form.append(input);
  146 |     document.body.append(form);
  147 |     form.submit();
  148 |   }, photo);
  149 |   await expect(page.getByRole('heading', { name: 'Read the words, too?' })).toBeVisible();
  150 |   s.close();
  151 | });
  152 | 
  153 | test('photos nobody uses are cleared after a day, and the others stay', async ({ page }) => {
  154 |   const photos = () =>
  155 |     page.evaluate(
  156 |       () =>
  157 |         new Promise<number>((resolve) => {
```