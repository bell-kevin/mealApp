import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asText, fileName, makeBackup, mergeBackup, readBackup } from '../src/core/backup.ts';
import { fromLinkData, toLinkData } from '../src/core/link.ts';
import { findRecipes, usedIn } from '../src/core/search.ts';
import { addToList, listAsText, type ShoppingItem } from '../src/core/shopping.ts';
import { clock, timesIn } from '../src/core/timers.ts';
import { blankRecipe, type Recipe, toRecipe } from '../src/core/types.ts';
import { makeZip, readZip } from '../src/core/zip.ts';

const recipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({ ...blankRecipe(id, 1000), title: 'Soup', ...over });
const join = async (parts: Uint8Array[]) => new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());

test('a zip comes back as it went in', async () => {
  const files = [
    { name: 'recipes/Crème brûlée.txt', data: new TextEncoder().encode('½ cup sugar') },
    { name: 'photos/a.jpg', data: new Uint8Array(70_000).map((_, i) => (i * 7) % 256) },
    { name: 'empty.txt', data: new Uint8Array() },
  ];
  const back = await readZip(await join(makeZip(files)));
  assert.deepEqual(back.map((f) => f.name), files.map((f) => f.name));
  back.forEach((f, i) => assert.deepEqual([...f.data], [...files[i]!.data]));
});

test('a damaged zip is refused', async () => {
  const zip = await join(makeZip([{ name: 'recipes.json', data: new TextEncoder().encode('{"app":"recipe-drawer"}') }]));
  zip[45] = zip[45]! ^ 1;
  await assert.rejects(readZip(zip));
  assert.equal(await readBackup(zip), null);
  assert.equal(await readBackup(new TextEncoder().encode('hello')), null);
});

test('a backup keeps every word and every photo', async () => {
  const r = recipe('r-soup1', { ingredients: '1½ cups stock\n2 onions', steps: 'Cook it.', notes: 'Good.', dish: 'photo-1', pages: ['photo-2'], favorite: true, made: ['2026-12-01'], kind: 'Soup' });
  const photos = ['photo-1', 'photo-2'].map((id, i) => ({ id, blob: new Blob([new Uint8Array([i, 2, 3])], { type: 'image/jpeg' }), width: 4, height: 3 }));
  const zip = await join(await makeBackup([r, recipe('r-soup2')], photos));
  const names = (await readZip(zip)).map((f) => f.name);
  assert.ok(names.includes('recipes/Soup.txt') && names.includes('recipes/Soup 2.txt'));
  const back = (await readBackup(zip))!;
  assert.deepEqual(back.recipes[0], r);
  assert.deepEqual(back.photos.map((p) => [p.id, p.width, p.blob.size, p.blob.type]), [['photo-1', 4, 3, 'image/jpeg'], ['photo-2', 4, 3, 'image/jpeg']]);
  assert.deepEqual([...new Uint8Array(await back.photos[1]!.blob.arrayBuffer())], [1, 2, 3]);
});

test('restoring never replaces a newer recipe', () => {
  const m = mergeBackup([recipe('r-1a1a', { updatedAt: 5 }), recipe('r-2b2b', { updatedAt: 5 })], [recipe('r-1a1a', { updatedAt: 4 }), recipe('r-2b2b', { updatedAt: 9 }), recipe('r-3c3c')]);
  assert.deepEqual([m.added, m.updated, m.same], [1, 1, 1]);
  assert.deepEqual(m.put.map((r) => r.id), ['r-2b2b', 'r-3c3c']);
});

test('a recipe travels in a link', async () => {
  const r = recipe('r-9z9z', { title: 'Crème brûlée', from: 'Aunt May', ingredients: '½ cup sugar\n6 egg yolks', steps: 'Bake.\nTorch.', kind: 'Dessert', favorite: true });
  const data = await toLinkData(r);
  assert.match(data, /^[\w-]+$/);
  const back = (await fromLinkData(data, 'r-new1', 7))!;
  assert.deepEqual(back, { ...recipe('r-new1'), title: 'Crème brûlée', from: 'Aunt May', ingredients: r.ingredients, steps: r.steps, kind: 'Dessert', createdAt: 7, updatedAt: 7 });
  assert.equal(await fromLinkData('1notarecipe', 'r-new1', 7), null);
  assert.equal(await fromLinkData('', 'r-new1', 7), null);
});

test('what comes from outside is checked', () => {
  assert.equal(toRecipe({ id: '../../x', title: 'a' }), null);
  assert.equal(toRecipe({ id: 'r-1234', title: ' ' }), null);
  assert.equal(toRecipe('x'), null);
  const r = toRecipe({ id: 'r-1234', title: 'A', kind: 'Poison', pages: ['ok-id', '<b>'], made: ['soon', '2026-01-02'], favorite: 'yes' })!;
  assert.deepEqual([r.kind, r.pages, r.made, r.favorite], [undefined, ['ok-id'], ['2026-01-02'], false]);
});

test('finds recipes by name, by ingredient and by both', () => {
  const list = [
    recipe('r-aaaa', { title: 'Tomato Soup', ingredients: '2 tomatoes\n1 onion', time: '25 min', createdAt: 1 }),
    recipe('r-bbbb', { title: 'Lemon Bars', ingredients: '3 eggs\n2 lemons\n1 cup sugar', kind: 'Dessert', favorite: true, createdAt: 2 }),
    recipe('r-cccc', { title: 'Omelet', ingredients: '3 eggs\n1 tomato', notes: 'Crème fraîche on top', time: '1 hr', createdAt: 3 }),
  ];
  const ids = (text: string, more = {}) => findRecipes(list, { text, ...more }, 'new').map((r) => r.title);
  assert.deepEqual(ids(''), ['Omelet', 'Lemon Bars', 'Tomato Soup']);
  assert.deepEqual(ids('tomatoes'), ['Tomato Soup', 'Omelet']);
  assert.deepEqual(ids('egg, lemon'), ['Lemon Bars']);
  assert.deepEqual(ids('creme'), ['Omelet']);
  assert.deepEqual(ids('', { quick: true }), ['Tomato Soup']);
  assert.deepEqual(ids('', { favorites: true }), ['Lemon Bars']);
  assert.deepEqual(ids('pizza'), []);
});

test('shows the ingredients a step uses', () => {
  const things = '2 tablespoons olive oil\n1 large onion, chopped\n3 cloves garlic, minced\n1½ pounds ripe tomatoes\n1 tsp baking soda\n1 tsp baking powder\nFor the top:\n¼ cup heavy cream';
  assert.deepEqual(usedIn('Warm the oil and cook the onion until soft.', things), ['2 tablespoons olive oil', '1 large onion, chopped']);
  assert.deepEqual(usedIn('Stir in the baking soda.', things), ['1 tsp baking soda']);
  assert.deepEqual(usedIn('Serve hot.', things), []);
  assert.deepEqual(usedIn('Swirl in the cream.', things), ['¼ cup heavy cream']);
});

test('finds the times in a step', () => {
  const t = (s: string) => timesIn(s).map((f) => [f.text, f.seconds]);
  assert.deepEqual(t('Simmer for 25 minutes, then rest 5 min.'), [['25 minutes', 1500], ['5 min', 300]]);
  assert.deepEqual(t('Bake at 350° for 55 to 60 minutes.'), [['55 to 60 minutes', 3300]]);
  assert.deepEqual(t('Bake 1 hour 20 minutes.'), [['1 hour 20 minutes', 4800]]);
  assert.deepEqual(t('Rise 1½ hours, or half an hour in a warm oven.'), [['1½ hours', 5400], ['half an hour', 1800]]);
  assert.deepEqual(t('Bring to a boil and simmer about one hour.'), [['one hour', 3600]]);
  assert.deepEqual(t('Let it sit a minute.'), []);
  assert.deepEqual(t('Add 2 cups. Cut in 4 pieces.'), []);
  assert.equal(clock(65), '1:05');
  assert.equal(clock(3661), '1:01:01');
});

test('the shopping list adds up', () => {
  let n = 0;
  const id = () => `i${n++}`;
  let list: ShoppingItem[] = addToList([], ['1 cup sugar', '2 eggs', 'salt'], 'Cake', id);
  list = addToList(list, ['½ cup sugar', '1 egg', 'Salt', '1 tsp sugar'], 'Pie', id);
  assert.deepEqual(list.map((i) => i.text), ['1½ cups sugar', '3 eggs', 'salt', '1 tsp sugar']);
  assert.deepEqual(list[0]!.recipes, ['Cake', 'Pie']);
  list[1]!.done = true;
  assert.equal(addToList(list, ['1 egg'], 'Pie', id).length, 5);
  assert.equal(listAsText(list), '- 1½ cups sugar\n- salt\n- 1 tsp sugar');
});

test('a recipe as plain text', () => {
  assert.equal(asText(recipe('r-1111', { serves: '4', ingredients: '1 onion', steps: 'Chop.\nCook.' })), 'Soup\nServes: 4\n\nINGREDIENTS\n1 onion\n\nSTEPS\n1. Chop.\n2. Cook.\n');
  assert.equal(fileName('Mom’s “best” pie / tart?'), 'Moms best pie tart');
  assert.equal(fileName('***'), 'Recipe');
});
