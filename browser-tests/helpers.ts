import { expect, type Page, type TestInfo } from '@playwright/test';

export const PRINTED = 'browser-tests/photos/printed.jpg';
export const WRITTEN = 'browser-tests/photos/written.jpg';
export const CURSIVE = 'browser-tests/photos/cursive.jpg';

export async function open(page: Page, hash = ''): Promise<void> {
  await page.goto(`./${hash}`);
  await expect(page.locator('main')).toBeVisible();
}

export async function withExamples(page: Page): Promise<void> {
  await open(page);
  await page.getByRole('button', { name: 'Look around with three examples' }).click();
  await expect(page.getByRole('status').filter({ hasText: '3 recipes' })).toBeVisible();
}

export const add = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Add' }).click();
export const card = (page: Page, name: string) => page.getByRole('main').getByRole('link', { name });
export const toast = (page: Page, text: string | RegExp) => page.locator('.toast').filter({ hasText: text });

export async function write(page: Page, r: { name: string; ingredients?: string; steps?: string }): Promise<void> {
  await add(page);
  await page.getByRole('button', { name: /Write it yourself/ }).click();
  await page.getByLabel('Name', { exact: true }).fill(r.name);
  if (r.ingredients) await page.getByLabel('Ingredients').fill(r.ingredients);
  if (r.steps) await page.getByLabel('Steps').fill(r.steps);
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: r.name })).toBeVisible();
}

/** Chooses photos from the Add button, as someone with pictures of a card would. */
export async function addPhotos(page: Page, files: string | string[]): Promise<void> {
  await add(page);
  await page.getByLabel(/Choose photos/).setInputFiles(files);
}

/** Every photo that shows has really been drawn. */
export async function photosShown(page: Page, count: number): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll('main img')].filter((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 50).length))
    .toBe(count);
}

export const tooWide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export async function shoot(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: `test-results/shots/${info.project.name}-${name}.png` });
}
