export const KINDS = [
  'Breakfast',
  'Main dish',
  'Soup',
  'Salad or side',
  'Bread',
  'Dessert',
  'Snack',
  'Drink',
] as const;
export type Kind = (typeof KINDS)[number];

/** Everything about a recipe except its photos, which are kept beside it. */
export interface Recipe {
  id: string;
  title: string;
  kind?: Kind;
  /** Whose recipe it is, or the book or site it came from. */
  from: string;
  /** As written: "4", "12 pancakes". */
  serves: string;
  /** As written: "40 min", "1 hr 20 min". */
  time: string;
  /** One a line. A line that ends in a colon is a heading. */
  ingredients: string;
  /** One a line. */
  steps: string;
  notes: string;
  /** A photo of the finished dish. */
  dish?: string;
  /** Photos of the recipe itself: a card, its back, a page. */
  pages: string[];
  favorite: boolean;
  /** The days it was made, as YYYY-MM-DD, oldest first. */
  made: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Photo {
  id: string;
  blob: Blob;
  width: number;
  height: number;
}

export function blankRecipe(id: string, now: number): Recipe {
  return {
    id,
    title: '',
    from: '',
    serves: '',
    time: '',
    ingredients: '',
    steps: '',
    notes: '',
    pages: [],
    favorite: false,
    made: [],
    createdAt: now,
    updatedAt: now,
  };
}

export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export const isHeading = (line: string): boolean => line.endsWith(':') && line.length <= 60;

/** Checks something read from a file or a link before it is trusted as a recipe. */
export function toRecipe(value: unknown): Recipe | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const str = (k: string, max = 20_000) => (typeof v[k] === 'string' ? (v[k] as string).slice(0, max) : '');
  const id = str('id', 64);
  const title = str('title', 300).trim();
  if (!/^[\w-]{4,64}$/.test(id) || !title) return null;
  const ids = (k: string) =>
    Array.isArray(v[k]) ? (v[k] as unknown[]).filter((p): p is string => typeof p === 'string' && /^[\w-]{4,64}$/.test(p)) : [];
  const when = (k: string) => (typeof v[k] === 'number' && Number.isFinite(v[k]) ? (v[k] as number) : 0);
  const recipe: Recipe = {
    id,
    title,
    from: str('from', 300),
    serves: str('serves', 100),
    time: str('time', 100),
    ingredients: str('ingredients'),
    steps: str('steps', 60_000),
    notes: str('notes'),
    pages: ids('pages').slice(0, 20),
    favorite: v.favorite === true,
    made: (Array.isArray(v.made) ? (v.made as unknown[]) : [])
      .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d))
      .sort(),
    createdAt: when('createdAt'),
    updatedAt: when('updatedAt'),
  };
  const dish = str('dish', 64);
  if (/^[\w-]{4,64}$/.test(dish)) recipe.dish = dish;
  const kind = KINDS.find((k) => k === v.kind);
  if (kind) recipe.kind = kind;
  return recipe;
}
