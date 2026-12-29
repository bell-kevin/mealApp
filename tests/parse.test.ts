import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessKind, ingredientness, minutesOf, parseRecipe, parseText, tidyTitle } from '../src/core/parse.ts';

const texts = (list: { text: string }[]) => list.map((l) => l.text);

test('a typed card without headings', () => {
  const p = parseRecipe([
    'SPICY GINGERBREAD',
    { text: '(Shirley G)', sameRow: true },
    '2 eggs',
    '3/4 c brown sugar',
    '3/4 c molasses',
    '3/4 c melted shortening',
    '2 1/2 c flour',
    '1/2 t cloves',
    '1/2 t baking powder',
    '2 t soda',
    '2 t ginger',
    '1 1/2 t cinnamon',
    '1/2 t nutmeg',
    '1 c boiling water',
    'Add beaten eggs to sugar, molasses and shorten-',
    'ing. Add dry ingredients. Add hot water.',
    'Bake in moderate oven.',
  ]);
  assert.equal(p.title, 'Spicy Gingerbread');
  assert.equal(p.from, 'Shirley G');
  assert.equal(p.ingredients.length, 12);
  assert.equal(p.ingredients[9]!.text, '1 1/2 t cinnamon');
  assert.deepEqual(texts(p.steps), ['Add beaten eggs to sugar, molasses and shortening.', 'Add dry ingredients. Add hot water.', 'Bake in moderate oven.']);
});

test('a step that runs on to a line starting with an amount stays a step', () => {
  const p = parseRecipe([
    'POUND CAKE',
    { text: 'B. Tate', sameRow: true },
    '1 lb. pure butter',
    '1 lb XXX sugar',
    '6 large eggs, 3 at a time',
    'c flour',
    '1/3 c pineapple juice',
    'Mix in order given, except when adding flour - add',
    '1 cup, mix well, then juice and mix well, then',
    'remaining flour. Grease 1 tube pan or 2 loaf pans,',
    'sprinkle with flour and shake out loose flour. Place',
    'cake in pre-heated 350° oven and bake for 1 hour.',
  ]);
  assert.equal(p.from, 'B. Tate');
  assert.deepEqual(texts(p.ingredients), ['1 lb. pure butter', '1 lb XXX sugar', '6 large eggs, 3 at a time', 'c flour', '1/3 c pineapple juice']);
  assert.deepEqual(texts(p.steps), [
    'Mix in order given, except when adding flour - add 1 cup, mix well, then juice and mix well, then remaining flour.',
    'Grease 1 tube pan or 2 loaf pans, sprinkle with flour and shake out loose flour.',
    'Place cake in pre-heated 350° oven and bake for 1 hour.',
  ]);
});

test('a card with loose ingredients and a line about whose recipe it is', () => {
  const lemon = parseRecipe(['LEMON SPONGE CAKE', '2 t butter', '1 c sugar', '3 eggs - seperated', '1/4 c flour', 'Pinch salt', 'Rind of 1 lemon', '5 T fresh lemon juice', '1 1/2 c milk', 'Cream butter and sugar, add 3 egg yolks, flour,', 'salt, lemon rind and juice, and 1/2 c milk.']);
  assert.equal(lemon.ingredients.length, 8);
  assert.equal(lemon.steps.length, 1);
  const chili = parseRecipe(['Pedernales River Chili', 'A favorite recipe of', 'Vice President and Mrs. Lyndon B. Johnson', '4 lbs. chili meat', '1 large onion', '2 cloves garlic', '6 tsps. chili powder', '—more if needed', 'Salt to taste', '2 cups of hot water', 'Put chili meat, onions and garlic in large heavy', 'boiler or skillet. Sear until light colored.']);
  assert.equal(chili.from, 'Vice President and Mrs. Lyndon B. Johnson');
  assert.equal(chili.ingredients.length, 7);
  assert.equal(chili.ingredients[0]!.text, '4 lbs. chili meat');
  assert.match(chili.steps[0]!.text, /^Put chili meat, onions and garlic in large heavy boiler or skillet\./);
});

test('a cookbook page with headings and numbered steps', () => {
  const p = parseRecipe(['Weeknight Tomato Soup', 'SERVES 4·40 MINUTES', 'INGREDIENTS', '2 tablespoons olive oil', '1 large onion, chopped', '½ teaspoon salt', 'METHOD', '1. Warm the oil in a heavy pot over medium', 'heat. Add the onion and cook until soft,', 'about 8 minutes.', '2. Stir in the garlic and cook for 1 minute', 'more.', '3. Serve hot.']);
  assert.equal(p.serves, '4');
  assert.equal(p.time, '40 min');
  assert.equal(p.ingredients.length, 3);
  assert.deepEqual(texts(p.steps), ['Warm the oil in a heavy pot over medium heat. Add the onion and cook until soft, about 8 minutes.', 'Stir in the garlic and cook for 1 minute more.', 'Serve hot.']);
  assert.deepEqual(p.steps[0]!.from, [7, 8, 9]);
});

test('text copied from a recipe site', () => {
  const p = parseText(`Jump to Recipe
Print Recipe
Buttermilk Pancakes
4.9 from 212 votes
Prep Time: 10 mins   Cook Time: 1 hr 15 mins   Yield: 12 pancakes
1x 2x 3x
Ingredients
▢ 1 1/2 cups (180g) all-purpose flour
▢ 1 tablespoon baking powder
For the topping:
• 3 Tbsp. unsalted butter, melted
salt
Instructions
Whisk the flour and baking powder in a large bowl.
Beat in the butter. Stir until just combined.
Notes
Leftovers freeze well.
Nutrition
Calories: 212`);
  assert.equal(p.title, 'Buttermilk Pancakes');
  assert.equal(p.serves, '12 pancakes');
  assert.equal(p.time, '1 hr 25 min');
  assert.deepEqual(texts(p.ingredients), ['1 1/2 cups (180g) all-purpose flour', '1 tablespoon baking powder', 'For the topping:', '3 Tbsp. unsalted butter, melted', 'salt']);
  assert.deepEqual(texts(p.steps), ['Whisk the flour and baking powder in a large bowl.', 'Beat in the butter. Stir until just combined.']);
  assert.deepEqual(texts(p.notes), ['Leftovers freeze well.']);
});

test('step numbers on a line of their own', () => {
  const p = parseText('Toast\nIngredients\n2 slices bread\nDirections\nStep 1\nToast the bread.\nStep 2\nButter it.\n');
  assert.deepEqual(texts(p.steps), ['Toast the bread.', 'Butter it.']);
});

test('no words get lost', () => {
  const p = parseText('Soup\nMy aunt made this every fall.\nIngredients\n1 onion\nMethod\nCook it.');
  assert.deepEqual(texts(p.notes), ['My aunt made this every fall.']);
});

test('tells an ingredient from a step', () => {
  assert.ok(ingredientness('2 cups pastry flour (after sifting)') > 0.7);
  assert.ok(ingredientness('Pinch salt') > 0.7);
  assert.ok(ingredientness('1. Warm the oil') < 0.3);
  assert.ok(ingredientness('Bake in moderate oven.') < 0.3);
  assert.ok(ingredientness('45 minutes in the oven') < 0.3);
});

test('titles and times', () => {
  assert.equal(tidyTitle('BREAD AND BUTTER PICKLES'), 'Bread and Butter Pickles');
  assert.equal(tidyTitle('Orange Cake.'), 'Orange Cake');
  assert.equal(minutesOf('1 hr 20 min'), 80);
  assert.equal(minutesOf('overnight'), null);
});

test('empty text gives an empty recipe', () => {
  const p = parseText('  \n ');
  assert.equal(p.title, '');
  assert.deepEqual(p.ingredients, []);
});

test('servings and time beside the name do not end up in it', () => {
  const r = parseText('Buttermilk Pancakes serves 4.25 minutes\n2 cups flour\nStir it.');
  assert.equal(r.title, 'Buttermilk Pancakes');
  assert.equal(r.serves, '4');
  assert.equal(r.time, '25 min');
  assert.equal(parseText('Soup that serves a crowd\n2 cups stock').title, 'Soup that serves a crowd');
});

test('the kind is guessed from the name', () => {
  const kinds = { 'Buttermilk Pancakes': 'Breakfast', 'Sunday Banana Bread': 'Bread', 'Chicken Noodle Soup': 'Soup', 'Beef Stew': 'Soup', 'Lemon Sponge Cake': 'Dessert', 'Chicken Pot Pie': 'Main dish', 'Aunt May’s Ginger Snaps': 'Dessert', 'Taco Salad': 'Salad or side', 'Sheet Pan Lemon Chicken': 'Main dish', 'Bread Pudding': 'Dessert', 'Hot Chocolate': 'Drink' };
  for (const [name, kind] of Object.entries(kinds)) assert.equal(guessKind(name), kind, name);
  assert.equal(guessKind('Grandma’s favorite'), undefined);
});
