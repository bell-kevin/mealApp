import { splitLine } from './amounts.ts';
import { minutesOf } from './parse.ts';
import { isHeading, type Kind, linesOf, type Recipe } from './types.ts';

export const plain = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** So that "tomatoes" finds "tomato" and "berry" finds "berries". */
export const stem = (w: string): string =>
  w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && /(?:oes|ches|shes|sses|xes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;

const words = (s: string) => plain(s).split(' ').filter(Boolean).map(stem);

export interface Filter {
  text: string;
  kind?: Kind;
  favorites?: boolean;
  /** Ready in 30 minutes or less. */
  quick?: boolean;
}
export type Order = 'new' | 'name' | 'made';

/** Every word has to turn up somewhere: "egg, lemon" lists what uses both. */
export function findRecipes(recipes: Recipe[], filter: Filter, order: Order): Recipe[] {
  const wanted = words(filter.text);
  const scored: { r: Recipe; score: number }[] = [];
  for (const r of recipes) {
    if (filter.kind && r.kind !== filter.kind) continue;
    if (filter.favorites && !r.favorite) continue;
    if (filter.quick && !((minutesOf(r.time) ?? Infinity) <= 30)) continue;
    let score = 0;
    if (wanted.length) {
      const title = words(r.title);
      const things = words(r.ingredients);
      const rest = words(`${r.from} ${r.kind ?? ''} ${r.notes} ${r.steps}`);
      const every = wanted.every((w) => {
        const hit = (list: string[]) => list.some((x) => x.startsWith(w));
        const s = hit(title) ? 9 : hit(things) ? 3 : hit(rest) ? 1 : 0;
        score += s;
        return s > 0;
      });
      if (!every) continue;
    }
    scored.push({ r, score });
  }
  const by: Record<Order, (a: Recipe, b: Recipe) => number> = {
    new: (a, b) => b.createdAt - a.createdAt,
    name: (a, b) => a.title.localeCompare(b.title),
    made: (a, b) => b.made.length - a.made.length || b.createdAt - a.createdAt,
  };
  return scored.sort((a, b) => b.score - a.score || by[order](a.r, b.r)).map((s) => s.r);
}

const FILLER = new Set(
  'cup tablespoon tbsp teaspoon tsp pound lb ounce oz gram can jar package clove large small medium fresh dried ground chopped minced sliced diced grated melted softened beaten separated whole ripe extra virgin all purpose plain unsalted salted of and or to taste the a an for with cut into piece at room temperature optional more plus about packed heavy light dark hot cold warm boiling frozen peeled pinch dash c t g ml kg qt pt stick slice bunch sprig stalk head finely roughly freshly thinly lightly divided shaken needed if you like your favorite'.split(' ')
);

/** The ingredients a step talks about, to show beside it while cooking. */
export function usedIn(step: string, ingredients: string): string[] {
  const said = new Set(words(step));
  const lines = linesOf(ingredients).filter((l) => !isHeading(l));
  const names = lines.map((line) => words(splitLine(line).rest.replace(/\([^)]*\)/g, ' ')).filter((w) => !FILLER.has(w) && !/^\d+$/.test(w)));
  const count = new Map<string, number>();
  for (const n of names) for (const w of new Set(n)) count.set(w, (count.get(w) ?? 0) + 1);
  return lines.filter((_, i) => {
    const n = names[i]!;
    const hits = n.filter((w) => said.has(w));
    if (!hits.length) return false;
    // "baking soda" and "baking powder" share a word: that one alone is no match.
    return hits.some((w) => count.get(w) === 1) || hits.length === n.length;
  });
}
