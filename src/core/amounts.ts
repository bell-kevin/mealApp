// Reads the amounts in an ingredient line, multiplies them, and writes them
// back the way a recipe would: 1½ cups, not 1.5 cups.

const GLYPHS: Record<string, number> = {
  '¼': 1 / 4,
  '½': 1 / 2,
  '¾': 3 / 4,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅕': 1 / 5,
  '⅖': 2 / 5,
  '⅗': 3 / 5,
  '⅘': 4 / 5,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
};
const G = Object.keys(GLYPHS).join('');

// 1 1/2, 1½, 1/2, ½, 1.5, 1,5 and 2, in that order of preference.
const NUMBER = `(?:\\d+\\s*[${G}]|\\d+\\s+\\d+\\s*[/⁄]\\s*\\d+|\\d+\\s*[/⁄]\\s*\\d+|[${G}]|\\d+(?:[.,]\\d+)?)`;
const AMOUNT = `${NUMBER}(?:\\s*(?:-|–|—|to|or)\\s*${NUMBER})?`;

const METRIC = 'grams?|g|kg|kilograms?|ml|milliliters?|millilitres?|l|liters?|litres?';
const UNITS =
  'cups?|c|tablespoons?|tbsps?|tbs|tb|teaspoons?|tsps?|pounds?|lbs?|ounces?|oz|pints?|pts?|quarts?|qts?|gallons?|sticks?|cloves?|cans?|jars?|packages?|pkgs?|slices?|pinch(?:es)?|dash(?:es)?|handfuls?|bunch(?:es)?|sprigs?|stalks?|heads?|' +
  METRIC;
const CONTAINER = 'cans?|jars?|packages?|pkgs?|packets?|bags?|boxe?s?|bottles?|tins?|cartons?|containers?|tubes?|blocks?|envelopes?';

export function parseNumber(text: string): number {
  const t = text.trim().replace('⁄', '/');
  const mixed = t.match(new RegExp(`^(\\d+)?\\s*([${G}])$`));
  if (mixed) return Number(mixed[1] ?? 0) + GLYPHS[mixed[2]!]!;
  const slash = t.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (slash) return Number(slash[1] ?? 0) + Number(slash[2]) / Number(slash[3]);
  return Number(t.replace(',', '.'));
}

const NICE: [number, string][] = [
  [0, ''],
  [1 / 16, '1/16'],
  [1 / 8, '⅛'],
  [1 / 6, '⅙'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [5 / 6, '⅚'],
  [7 / 8, '⅞'],
  [1, ''],
];

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n >= 20) return String(Math.round(n));
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  let best = NICE[0]!;
  for (const f of NICE) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  // Close enough to measure with a spoon; anything else is written as a decimal.
  if (Math.abs(best[0] - rest) > 0.025 || (whole === 0 && best[0] === 0)) {
    return String(Number(n.toFixed(2)));
  }
  if (best[0] === 1) return String(whole + 1);
  if (!best[1]) return String(whole);
  if (best[1].includes('/')) return whole ? `${whole} ${best[1]}` : best[1];
  return whole ? `${whole}${best[1]}` : best[1];
}

const PLURALS: Record<string, string> = {
  cup: 'cups',
  tablespoon: 'tablespoons',
  teaspoon: 'teaspoons',
  pound: 'pounds',
  ounce: 'ounces',
  pint: 'pints',
  quart: 'quarts',
  gallon: 'gallons',
  stick: 'sticks',
  clove: 'cloves',
  can: 'cans',
  jar: 'jars',
  package: 'packages',
  slice: 'slices',
  pinch: 'pinches',
  dash: 'dashes',
  handful: 'handfuls',
  bunch: 'bunches',
  sprig: 'sprigs',
  stalk: 'stalks',
  head: 'heads',
  egg: 'eggs',
  gram: 'grams',
  liter: 'liters',
  litre: 'litres',
};
const SINGULARS = Object.fromEntries(Object.entries(PLURALS).map(([a, b]) => [b, a]));

function agree(word: string, n: number): string {
  const low = word.toLowerCase();
  const next = n > 1 ? PLURALS[low] : SINGULARS[low];
  if (!next) return word;
  return word[0] === word[0]!.toUpperCase() && word[0] !== word[0]!.toLowerCase() ? next[0]!.toUpperCase() + next.slice(1) : next;
}

function scaleAmount(text: string, by: number): { text: string; top: number } {
  const parts = text.match(new RegExp(`^(${NUMBER})(?:(\\s*(?:-|–|—|to|or)\\s*)(${NUMBER}))?$`));
  if (!parts) return { text, top: NaN };
  const a = parseNumber(parts[1]!) * by;
  if (!parts[3]) return { text: formatNumber(a), top: a };
  const b = parseNumber(parts[3]) * by;
  return { text: formatNumber(a) + parts[2] + formatNumber(b), top: b };
}

export interface LineParts {
  /** The amount as written, or an empty string. */
  amount: string;
  rest: string;
}

/** Splits "1½ cups flour" into its amount and the rest. */
export function splitLine(line: string): LineParts {
  const m = line.match(new RegExp(`^(${AMOUNT})(?=\\s|[a-zA-Z(]|$)\\s*(.*)$`));
  return m ? { amount: m[1]!, rest: m[2]! } : { amount: '', rest: line };
}

/**
 * An ingredient line for a bigger or smaller batch. The size of a can or a
 * package stays as it is: twice "1 (14 oz) can" is "2 (14 oz) cans".
 */
export function scaleLine(line: string, by: number): string {
  if (by === 1) return line;
  const { amount, rest } = splitLine(line);
  if (!amount) return line;
  const first = scaleAmount(amount, by);
  if (Number.isNaN(first.top)) return line;
  let tail = rest;
  const glued = new RegExp(`^(${METRIC}|oz|lbs?)\\b`, 'i').test(tail) && !/\s$/.test(line.slice(0, amount.length + 1));

  // The unit, a counted egg, or the container after its size in brackets.
  const size = tail.match(new RegExp(`^(\\([^)]*\\)\\s*|\\d+(?:\\.\\d+)?[- ]?(?:oz|ounce|g|gram|ml|lb|pound)\\.?s?\\s+)(${CONTAINER})\\b`, 'i'));
  if (size) {
    tail = size[1] + agree(size[2]!, first.top) + tail.slice(size[0].length);
  } else {
    tail = tail.replace(/^((?:(?:extra[- ])?(?:large|small|medium|whole|beaten|separated)\s+)?)([a-zA-Z]+)/i, (_, lead: string, w: string) => lead + agree(w, first.top));
    // "1 cup (240 ml)" and "1 cup plus 2 tablespoons" carry a second amount.
    const packed = new RegExp(`^(?:${CONTAINER})\\b`, 'i').test(rest) || /\beach\)/i.test(rest);
    if (!packed) tail = tail.replace(new RegExp(`(\\(\\s*(?:about\\s+)?|\\b(?:plus|and)\\s+|\\+\\s*)(${AMOUNT})(\\s*)(${UNITS})\\b`, 'gi'), (_, lead: string, n: string, gap: string, unit: string) => {
      const s = scaleAmount(n, by);
      return lead + s.text + gap + agree(unit, s.top);
    });
  }
  return first.text + (glued ? '' : ' ') + tail;
}

/** The number of servings in "4", "Serves 4 to 6" or "12 pancakes". */
export function servingsIn(text: string): number | null {
  const m = text.match(new RegExp(NUMBER));
  if (!m) return null;
  const n = parseNumber(m[0]);
  return n > 0 && n <= 500 ? n : null;
}

/** The serves line for a bigger or smaller batch: "12 pancakes" to "24 pancakes". */
export function scaleServes(text: string, by: number): string {
  return text.replace(new RegExp(AMOUNT), (m) => scaleAmount(m, by).text);
}

const UNIT_KEY: [RegExp, string][] = [
  [/^(?:cups?|c)\.?$/i, 'cup'],
  [/^(?:tablespoons?|tbsps?|tbs|tb)\.?$/i, 'tablespoon'],
  [/^(?:teaspoons?|tsps?)\.?$/i, 'teaspoon'],
  [/^(?:pounds?|lbs?)\.?$/i, 'pound'],
  [/^(?:ounces?|oz)\.?$/i, 'ounce'],
];

/** What two lines must share to be added up: the unit and the words after it. */
export function sumKey(line: string): { key: string; amount: number } | null {
  const { amount, rest } = splitLine(line);
  if (!amount || !new RegExp(`^${NUMBER}$`).test(amount)) return null;
  const words = rest.trim().split(/\s+/);
  const raw = words[0] ?? '';
  const known = UNIT_KEY.find(([r]) => (raw === 'T' ? false : r.test(raw)));
  const unit = raw === 'T' ? 'tablespoon' : raw === 't' ? 'teaspoon' : (known?.[1] ?? '');
  const thing = (unit ? words.slice(1) : words).join(' ').toLowerCase().replace(/^of\s+/, '');
  if (!thing) return null;
  return { key: `${unit}|${thing.split(' ').map((w) => SINGULARS[w] ?? w).join(' ')}`, amount: parseNumber(amount) };
}

export function withAmount(line: string, amount: number): string {
  const { rest } = splitLine(line);
  return `${formatNumber(amount)} ${rest.replace(/^([a-zA-Z]+)/, (w) => agree(w, amount))}`;
}

const TOO_MUCH: [RegExp, number][] = [
  [/^(?:tsps?|teaspoons?|t)\b/, 12],
  [/^(?:tbsps?|tablespoons?|T)\b/, 16],
  [/^(?:cups?|c)\b/, 16],
  [/^(?:large |small |medium )?eggs?\b/, 24],
];

/** An amount that nobody cooks with, like 34 teaspoons, was most likely misread. */
export function unlikely(line: string): boolean {
  const { amount, rest } = splitLine(line);
  if (!amount) return false;
  const n = parseNumber(amount.split(/\s*(?:-|–|—|to|or)\s*/)[0]!);
  // "34 teaspoon" and "4 cup" were 3/4 and 1/4: more than one would be plural.
  if (n >= 2 && /^(?:cup|teaspoon|tablespoon|pound|ounce)\b/i.test(rest)) return true;
  // "31 oz" was 3½: cans, jars and packages come in a few sizes.
  if (/^(?:oz|ounces?)\b/i.test(rest) && n > 12 && ![14, 14.5, 15, 15.5, 16, 18, 20, 22, 24, 28, 30, 32, 36, 40, 48, 64].includes(n)) return true;
  return TOO_MUCH.some(([r, max]) => r.test(rest.trim()) && n > max);
}
