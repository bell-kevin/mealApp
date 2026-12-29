import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatNumber, parseNumber, scaleLine, scaleServes, servingsIn, splitLine, sumKey, unlikely, withAmount } from '../src/core/amounts.ts';

test('reads amounts however they are written', () => {
  for (const [text, n] of [['2', 2], ['1/2', 0.5], ['1 1/2', 1.5], ['1½', 1.5], ['1 ½', 1.5], ['¾', 0.75], ['1.5', 1.5], ['0,5', 0.5]] as const) {
    assert.equal(parseNumber(text), n, text);
  }
});

test('writes amounts the way a recipe does', () => {
  assert.equal(formatNumber(1.5), '1½');
  assert.equal(formatNumber(0.25), '¼');
  assert.equal(formatNumber(2 / 3), '⅔');
  assert.equal(formatNumber(0.99999), '1');
  assert.equal(formatNumber(3), '3');
  assert.equal(formatNumber(270), '270');
  assert.equal(formatNumber(0.0625), '1/16');
  assert.equal(formatNumber(1.44), '1.44');
});

test('makes a bigger or smaller batch', () => {
  assert.equal(scaleLine('1 cup sugar', 2), '2 cups sugar');
  assert.equal(scaleLine('2 cups sugar', 0.5), '1 cup sugar');
  assert.equal(scaleLine('1 1/2 cups flour', 2), '3 cups flour');
  assert.equal(scaleLine('¾ teaspoon salt', 2), '1½ teaspoons salt');
  assert.equal(scaleLine('1/3 cup melted butter', 2), '⅔ cup melted butter');
  assert.equal(scaleLine('1 egg, beaten', 3), '3 eggs, beaten');
  assert.equal(scaleLine('2 large eggs', 0.5), '1 large egg');
  assert.equal(scaleLine('2-3 cloves garlic', 2), '4-6 cloves garlic');
  assert.equal(scaleLine('2 to 3 cloves garlic', 2), '4 to 6 cloves garlic');
  assert.equal(scaleLine('200g flour', 1.5), '300g flour');
  assert.equal(scaleLine('Pinch of salt', 2), 'Pinch of salt');
  assert.equal(scaleLine('Salt to taste', 3), 'Salt to taste');
});

test('scales a second amount but not the size of a can', () => {
  assert.equal(scaleLine('1 1/2 cups (180g) all-purpose flour', 2), '3 cups (360g) all-purpose flour');
  assert.equal(scaleLine('1 cup plus 2 tablespoons milk', 2), '2 cups plus 4 tablespoons milk');
  assert.equal(scaleLine('1 (14 oz) can tomatoes', 2), '2 (14 oz) cans tomatoes');
  assert.equal(scaleLine('1 14-oz can tomatoes', 2), '2 14-oz cans tomatoes');
  assert.equal(scaleLine('2 cans (15 oz each) beans', 2), '4 cans (15 oz each) beans');
});

test('leaves a line alone at the written size', () => {
  assert.equal(scaleLine('1 1/2 cups flour', 1), '1 1/2 cups flour');
});

test('splits the amount from the rest', () => {
  assert.deepEqual(splitLine('1½ cups flour'), { amount: '1½', rest: 'cups flour' });
  assert.deepEqual(splitLine('3/4 c brown sugar'), { amount: '3/4', rest: 'c brown sugar' });
  assert.deepEqual(splitLine('Pinch salt'), { amount: '', rest: 'Pinch salt' });
  assert.deepEqual(splitLine('7up'), { amount: '7', rest: 'up' });
});

test('finds and scales servings', () => {
  assert.equal(servingsIn('Serves 4'), 4);
  assert.equal(servingsIn('12 pancakes'), 12);
  assert.equal(servingsIn('a crowd'), null);
  assert.equal(scaleServes('12 pancakes', 2), '24 pancakes');
  assert.equal(scaleServes('4 to 6', 2), '8 to 12');
});

test('adds up the same thing in the same unit', () => {
  assert.equal(sumKey('2 eggs')!.key, sumKey('1 egg')!.key);
  assert.equal(sumKey('1 cup sugar')!.key, sumKey('2 cups sugar')!.key);
  assert.equal(sumKey('1 c sugar')!.key, sumKey('2 cups sugar')!.key);
  assert.notEqual(sumKey('1 cup sugar')!.key, sumKey('1 tsp sugar')!.key);
  assert.equal(sumKey('salt'), null);
  assert.equal(sumKey('2-3 onions'), null);
  assert.equal(withAmount('1 cup sugar', 3), '3 cups sugar');
});

test('notices an amount that was most likely misread', () => {
  assert.equal(unlikely('34 teaspoon sugar'), true);
  assert.equal(unlikely('14 cup cream'), true);
  assert.equal(unlikely('3/4 teaspoon sugar'), false);
  assert.equal(unlikely('28 tsp. salt'), true);
  assert.equal(unlikely('24 cookies'), false);
  assert.equal(unlikely('4 cup milk'), true);
  assert.equal(unlikely('4 cups milk'), false);
  assert.equal(unlikely('31 oz cheese'), true);
  assert.equal(unlikely('28 oz tomatoes'), false);
});
