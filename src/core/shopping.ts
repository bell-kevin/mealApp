import { sumKey, withAmount } from './amounts.ts';

export interface ShoppingItem {
  id: string;
  text: string;
  /** The recipes it is for. */
  recipes: string[];
  done: boolean;
}

/** Adds lines to the list. "1 cup sugar" twice becomes "2 cups sugar". */
export function addToList(list: ShoppingItem[], lines: string[], recipe: string, newId: () => string): ShoppingItem[] {
  const out = list.map((i) => ({ ...i }));
  for (const text of lines) {
    const mine = sumKey(text);
    const same = out.find((i) => {
      if (i.done) return false;
      const theirs = sumKey(i.text);
      return mine && theirs ? mine.key === theirs.key : !mine && !theirs && i.text.toLowerCase() === text.toLowerCase();
    });
    if (same) {
      const theirs = sumKey(same.text);
      if (mine && theirs) same.text = withAmount(same.text, mine.amount + theirs.amount);
      if (recipe && !same.recipes.includes(recipe)) same.recipes = [...same.recipes, recipe];
    } else out.push({ id: newId(), text, recipes: recipe ? [recipe] : [], done: false });
  }
  return out;
}

export const listAsText = (list: ShoppingItem[]): string =>
  list
    .filter((i) => !i.done)
    .map((i) => `- ${i.text}`)
    .join('\n');
