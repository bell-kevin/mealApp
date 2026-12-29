import { expect, test } from '@playwright/test';
import { add, addPhotos, card, open, photosShown, PRINTED, shoot, toast, tooWide, withExamples, write, WRITTEN } from './helpers.ts';

test('a recipe written by hand is there after a reload, and can be found by an ingredient', async ({ page }, info) => {
  await open(page);
  await shoot(page, info, 'empty');
  await write(page, { name: 'Peach Cobbler', ingredients: '6 peaches\n1 cup flour\n3/4 cup sugar', steps: 'Slice the peaches.\nBake 45 minutes.' });
  await expect(toast(page, 'Saved on this device')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Peach Cobbler' })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await write(page, { name: 'Plain Rice', ingredients: '1 cup rice' });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('searchbox').fill('peach sugar');
  await expect(card(page, 'Peach Cobbler')).toBeVisible();
  await expect(card(page, 'Plain Rice')).toHaveCount(0);
  await page.getByRole('searchbox').fill('anchovy');
  await page.getByRole('button', { name: 'Show all recipes' }).click();
  await expect(card(page, 'Plain Rice')).toBeVisible();
});

test('a name is needed to save, and nothing typed is lost on the way', async ({ page }) => {
  await open(page);
  await add(page);
  await page.getByRole('button', { name: /Write it yourself/ }).click();
  await page.getByLabel('Ingredients').fill('2 eggs');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByText('A recipe needs a name to be saved.')).toBeVisible();
  await page.waitForTimeout(700);
  await page.goto('about:blank'); // The phone rings, and the browser drops the page.
  await open(page);
  await page.getByRole('button', { name: 'Keep going' }).click();
  await expect(page.getByLabel('Ingredients')).toHaveValue('2 eggs');
  await page.getByLabel('Name', { exact: true }).fill('Eggs');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'Eggs' })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Keep going' })).toHaveCount(0);
});

test('a photo can be the recipe, and it is still there later', async ({ page }, info) => {
  await open(page);
  await addPhotos(page, [PRINTED, 'browser-tests/photos/written.jpg']);
  await expect(page.getByRole('heading', { name: 'Read the words, too?' })).toBeVisible();
  await shoot(page, info, 'ask');
  await page.getByRole('button', { name: 'Just keep the photo' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Two cards');
  await photosShown(page, 2);
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'Two cards' })).toBeVisible();
  await page.reload();
  await photosShown(page, 2);
  await page.getByRole('button', { name: 'Open photo 1 of 2' }).click();
  const viewer = page.getByRole('dialog');
  await viewer.getByRole('button', { name: 'Next photo' }).click();
  await expect(viewer.getByText('2 of 2')).toBeVisible();
  await viewer.getByRole('button', { name: 'Make the photo bigger' }).click();
  await viewer.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await photosShown(page, 1);
});

test('changing the batch size, then sending what is missing to the shopping list', async ({ page }, info) => {
  await withExamples(page);
  await shoot(page, info, 'home');
  await card(page, 'Buttermilk Pancakes').click();
  await shoot(page, info, 'recipe');
  const things = page.getByRole('region', { name: 'Ingredients' });
  const first = await things.getByRole('listitem').first().innerText();
  await things.getByRole('button', { name: '2 times the recipe' }).click();
  await expect(things.getByRole('listitem').first()).not.toHaveText(first);
  await things.getByRole('checkbox').first().check();
  await things.getByRole('button', { name: /to shopping/ }).click();
  await toast(page, 'added to your shopping list').getByRole('button', { name: 'Open it' }).click();
  await expect(page.getByRole('heading', { name: 'Shopping list' })).toBeVisible();
  await page.getByLabel('Add something to buy').fill('Paper towels');
  await page.keyboard.press('Enter');
  await page.getByText('Paper towels').click();
  await expect(page.getByText('In the cart')).toBeVisible();
  await shoot(page, info, 'shopping');
  await page.reload();
  await expect(page.getByText('In the cart')).toBeVisible();
  await page.getByRole('button', { name: 'Clear these' }).click();
  await expect(page.getByText('Paper towels')).toHaveCount(0);
});

test('cooking goes step by step, with timers that ring', async ({ page }, info) => {
  await page.clock.install({ time: new Date('2026-12-29T17:00:00-07:00') });
  await withExamples(page);
  await card(page, 'Weeknight Tomato Soup').click();
  await page.getByRole('button', { name: 'Start cooking' }).click();
  await expect(page.getByText(/^Step 1 of/)).toBeVisible();
  const timer = page.getByRole('button', { name: /^Start a timer for/ });
  while (!(await timer.count())) await page.getByRole('button', { name: 'Next step' }).click();
  await timer.first().click();
  await expect(page.getByRole('list', { name: 'Timers' })).toBeVisible();
  await shoot(page, info, 'cook');
  await page.getByRole('button', { name: 'Ingredients' }).click();
  await shoot(page, info, 'cook-ingredients');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.clock.fastForward('02:00:00');
  await expect(page.getByText('Time’s up')).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('Time’s up')).toHaveCount(0);
  while (await page.getByRole('button', { name: 'Next step' }).count()) await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'I made it' }).click();
  await expect(page.getByText(/Made once, on December 29/)).toBeVisible();
});

test('editing, a favorite, deleting and undoing it', async ({ page }) => {
  await withExamples(page);
  await card(page, 'Buttermilk Pancakes').click();
  await page.getByRole('button', { name: 'Favorite' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Notes').fill('Good with blueberries');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByText('Good with blueberries')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Favorites' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 recipe' })).toBeVisible();
  await card(page, 'Buttermilk Pancakes').click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No recipe has all of that.')).toBeVisible();
  await toast(page, 'deleted').getByRole('button', { name: 'Undo' }).click();
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
  await page.reload();
  await expect(card(page, 'Buttermilk Pancakes')).toBeVisible();
});

test('a photo of the dish goes on the card, and a page photo can be turned and removed', async ({ page }, info) => {
  await withExamples(page);
  await card(page, 'Buttermilk Pancakes').click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Choose one').setInputFiles(WRITTEN);
  await photosShown(page, 1);
  await page.getByLabel('Add a photo of the written recipe').setInputFiles(PRINTED);
  await photosShown(page, 2);
  const page1 = page.getByRole('button', { name: 'Photo 1 of the recipe' });
  const shape = () => page1.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth > i.naturalHeight);
  expect(await shape()).toBe(true);
  await page1.click();
  await page.getByRole('button', { name: 'Turn it' }).click();
  await expect.poll(shape).toBe(false);
  await page.getByRole('button', { name: 'Remove it' }).click();
  await expect(page1).toHaveCount(0);
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await photosShown(page, 1);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await photosShown(page, 1);
  await shoot(page, info, 'home-with-photo');
});

test('on paper there are no buttons', async ({ page }, info) => {
  await withExamples(page);
  await card(page, 'Weeknight Tomato Soup').click();
  await page.emulateMedia({ media: 'print', colorScheme: 'light' });
  await expect(page.getByRole('heading', { name: 'Weeknight Tomato Soup' })).toBeVisible();
  await expect(page.locator('button:visible')).toHaveCount(0);
  await shoot(page, info, 'print');
});

test('a pasted recipe is sorted into its parts', async ({ page }) => {
  await open(page);
  await add(page);
  await page.getByRole('button', { name: /Paste a recipe/ }).click();
  await page.getByLabel('The recipe').fill('https://example.com/pie');
  await expect(page.getByText('That’s only the address.')).toBeVisible();
  await page.getByLabel('The recipe').fill('Skillet Cornbread\nServes 8\nIngredients\n1 cup cornmeal\n1 cup flour\n1/4 cup butter\nDirections\n1. Heat the oven to 400°F.\n2. Mix everything and bake 20 minutes.');
  await page.getByRole('button', { name: 'Sort it into a recipe' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Skillet Cornbread');
  await expect(page.getByRole('button', { name: 'Bread' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Serves')).toHaveValue('8');
  await expect(page.getByLabel('Ingredients')).toHaveValue('1 cup cornmeal\n1 cup flour\n1/4 cup butter');
  await expect(page.getByLabel('Steps')).toHaveValue('Heat the oven to 400°F.\nMix everything and bake 20 minutes.');
});

test('a recipe goes to someone else as a link', async ({ page, browser }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: (d: ShareData) => ((window as unknown as { sent: ShareData }).sent = d) && Promise.resolve() });
    Object.defineProperty(navigator, 'canShare', { value: () => true });
  });
  await withExamples(page);
  await card(page, 'Sheet Pan Lemon Chicken').click();
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: /Send a link/ }).click();
  await page.waitForFunction(() => 'sent' in window);
  const url = await page.evaluate(() => (window as unknown as { sent: ShareData }).sent.url!);
  expect(url).toContain('/mealApp/#/get/');
  const other = await (await browser.newContext()).newPage();
  await other.goto(url);
  await other.getByRole('button', { name: 'Save it in my drawer' }).click();
  await expect(toast(other, 'Saved')).toBeVisible();
  await other.reload();
  await expect(other.getByRole('heading', { name: 'Sheet Pan Lemon Chicken' })).toBeVisible();
  await other.context().close();
});

for (const [size, label] of [
  ['16px', 'usual'],
  ['25px', 'large'],
] as const) {
  test(`nothing is cut off or hidden with ${label} text`, async ({ page }, info) => {
    await page.addInitScript((s) => {
      new MutationObserver((_, o) => {
        if (document.documentElement) {
          document.documentElement.style.fontSize = s;
          o.disconnect();
        }
      }).observe(document, { childList: true });
    }, size);
    const look = async (name: string) => {
      expect.soft(await tooWide(page), name).toBeLessThanOrEqual(0);
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('button, h1, h2, .card-title, label.button, input, select')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 2 && !e.closest('.chips, .hidden') && (r.right > innerWidth + 1 || r.left < -1);
          })
          .map((e) => e.outerHTML.slice(0, 90))
      );
      expect.soft(cut, name).toEqual([]);
      if (label === 'large') await shoot(page, info, `large-${name}`);
    };
    await open(page);
    await look('empty');
    await withExamples(page);
    await look('home');
    await add(page);
    await look('add');
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await card(page, 'Sheet Pan Lemon Chicken').click();
    await look('recipe');
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await look('edit');
    await page.getByRole('button', { name: 'Leave it as it was' }).click();
    await page.getByRole('button', { name: 'Start cooking' }).click();
    await look('cook');
    await page.goto('./#/shopping');
    await look('shopping');
    await page.goto('./#/backup');
    await look('backup');
    await page.goto('./#/paste');
    await look('paste');
  });
}
