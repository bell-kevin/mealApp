import { blankRecipe, type Recipe } from './core/types.ts';
import { newId } from './store/id.ts';

/** Where the examples come from. They can be had again, so they need no backup. */
export const OURS = 'Recipe Drawer';

const EXAMPLES: Partial<Recipe>[] = [
  {
    title: 'Sheet Pan Lemon Chicken',
    kind: 'Main dish',
    serves: '4',
    time: '55 min',
    ingredients:
      '8 bone-in chicken thighs\n1½ pounds small potatoes, halved\n1 lemon, sliced\n4 cloves garlic, smashed\n3 tablespoons olive oil\n1 tablespoon dried oregano\n1½ teaspoons salt\n½ teaspoon black pepper',
    steps:
      'Heat the oven to 425°F.\nToss the potatoes, lemon and garlic with 2 tablespoons of the oil and half the salt on a large sheet pan.\nPat the chicken dry. Rub it with the rest of the oil and salt, the oregano and the pepper, then set it on top, skin side up.\nRoast for 40 to 45 minutes, until the skin is crisp and the thickest piece reads 165°F inside.\nRest for 5 minutes, then spoon the pan juices over everything.',
    notes: 'Any small vegetable that likes a hot oven works beside the potatoes.',
  },
  {
    title: 'Buttermilk Pancakes',
    kind: 'Breakfast',
    serves: '12 pancakes',
    time: '25 min',
    ingredients: '1½ cups all-purpose flour\n2 tablespoons sugar\n1 tablespoon baking powder\n¼ teaspoon baking soda\n½ teaspoon salt\n1¼ cups buttermilk\n1 large egg\n3 tablespoons butter, melted',
    steps:
      'Whisk the flour, sugar, baking powder, baking soda and salt in a large bowl.\nBeat the buttermilk and egg in a jug, then stir in the melted butter.\nPour the wet into the dry and stir until just combined. Lumps are fine. Let the batter rest for 5 minutes.\nHeat a lightly greased griddle over medium heat. Cook ¼ cup of batter at a time for 2 to 3 minutes, until bubbles open on top, then flip and cook 1 to 2 minutes more.',
    notes: 'Leftovers freeze well. Warm them in the toaster.',
  },
  {
    title: 'Weeknight Tomato Soup',
    kind: 'Soup',
    serves: '4',
    time: '40 min',
    ingredients: '2 tablespoons olive oil\n1 large onion, chopped\n3 cloves garlic, minced\n1 (28 oz) can whole tomatoes\n2 cups vegetable stock\n1 teaspoon sugar\n¾ teaspoon salt\n¼ cup heavy cream',
    steps:
      'Warm the oil in a heavy pot over medium heat. Cook the onion until soft, about 8 minutes.\nStir in the garlic and cook for 1 minute.\nAdd the tomatoes with their juice, the stock, sugar and salt. Bring to a boil, then simmer for 20 minutes.\nBlend until smooth, stir in the cream and taste for salt.',
    notes: '',
  },
];

export const exampleRecipes = (): Recipe[] => EXAMPLES.map((e, i) => ({ ...blankRecipe(newId(), Date.now() - i * 1000), from: OURS, ...e }));
