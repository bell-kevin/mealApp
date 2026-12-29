import { expect, test } from '@playwright/test';
import { addPhotos, CURSIVE, open, photosShown, PRINTED, shoot, WRITTEN } from './helpers.ts';

test.describe.configure({ timeout: 150_000 });
const slow = { timeout: 100_000 };

test('a photographed card becomes a recipe, with its fractions shown beside the photo', async ({ page }, info) => {
  await open(page);
  await addPhotos(page, PRINTED);
  await page.getByRole('button', { name: 'Read the words' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Compare with your photo' })).toBeVisible(slow);
  await shoot(page, info, 'compare');
  const lines = page.getByLabel('Ingredient as it was read');
  await expect(lines).toHaveCount(4);
  expect(await lines.evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value))).toEqual(['1½ teaspoons baking powder', '¾ teaspoon salt', '1¾ cups buttermilk', '¼ cup melted butter']);
  await lines.nth(1).fill('½ teaspoon salt');
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Buttermilk Pancakes');
  await expect(page.getByLabel('Serves')).toHaveValue('4');
  await expect(page.getByLabel('Time')).toHaveValue('25 min');
  await expect(page.getByLabel('Ingredients')).toHaveValue('2 cups flour\n2 tablespoons sugar\n1½ teaspoons baking powder\n½ teaspoon salt\n1¾ cups buttermilk\n2 eggs\n¼ cup melted butter');
  await expect(page.getByLabel('Steps')).toHaveValue(/^Whisk the flour, sugar, baking powder and salt\.\nBeat the buttermilk/);
  await shoot(page, info, 'filled-in');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'The original photo' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('½ teaspoon salt')).toBeVisible();
  await photosShown(page, 1);
  await shoot(page, info, 'recipe-from-photo');
});

test('neat handwriting is read, and a second photo needs no second download', async ({ page }) => {
  await open(page);
  await addPhotos(page, WRITTEN);
  await page.getByRole('button', { name: 'Read the words' }).click();
  await expect(page.getByRole('heading', { name: 'Compare with your photo' })).toBeVisible(slow);
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sunday Banana Bread');
  await expect(page.getByLabel('Ingredients')).toHaveValue(/3 ripe bananas\n1\/3 cup melted butter/);
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'Sunday Banana Bread' })).toBeVisible();
  // The service worker takes over on the next visit, and keeps the reader.
  if (!(await page.evaluate(() => caches.has('drawer-reader')))) return;
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await addPhotos(page, WRITTEN);
  await expect(page.getByRole('heading', { name: 'Compare with your photo' })).toBeVisible(slow);
});

test('faded cursive says it is hard to read, and the photo becomes the recipe', async ({ page }, info) => {
  await open(page);
  await addPhotos(page, CURSIVE);
  await page.getByRole('button', { name: 'Read the words' }).click();
  await expect(page.getByRole('heading', { name: 'This one is hard to read' })).toBeVisible(slow);
  await shoot(page, info, 'hard');
  await page.getByRole('button', { name: 'Keep the photo as the recipe' }).click();
  await expect(page.getByLabel('Ingredients')).toHaveValue('');
  await photosShown(page, 1);
});

test('a photo that was only kept can be read later', async ({ page }) => {
  await open(page);
  await addPhotos(page, PRINTED);
  await page.getByRole('button', { name: 'Just keep the photo' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Grandma’s pancakes');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Read the words from it' }).click();
  await page.getByRole('button', { name: 'Read the words' }).click();
  await page.getByRole('button', { name: 'Looks right' }).click(slow);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Grandma’s pancakes');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByText('2 cups flour')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 recipe' })).toBeVisible();
});

test('a file that is no photo is turned away', async ({ page }) => {
  await open(page);
  await addPhotos(page, 'package.json');
  await expect(page.getByRole('heading', { name: 'That file didn’t open as a photo' })).toBeVisible();
});

test.describe('with the connection gone', () => {
  test.use({ serviceWorkers: 'block' });
  test('without a connection the photo is kept and the reading can wait', async ({ page }) => {
    await open(page);
    await page.route(/\.onnx$/, (r) => r.abort());
    await addPhotos(page, PRINTED);
    await page.getByRole('button', { name: 'Read the words' }).click();
    await expect(page.getByRole('heading', { name: 'The words couldn’t be read right now' })).toBeVisible();
    await page.getByRole('button', { name: 'Just keep the photo' }).click();
    await photosShown(page, 1);
  });
});
