// Turns the lines of a recipe, read from a photo or pasted from a page, into a
// title, ingredients and steps. It never throws words away: what it can't place
// ends up in the notes.

import { splitLine } from './amounts.ts';
import type { Kind } from './types.ts';

export interface SourceLine {
  text: string;
  /** On the same row of the card as the line before it, further right. */
  sameRow?: boolean;
}

/** A line of the result and the lines it was made from. */
export interface Placed {
  text: string;
  from: number[];
}

export interface Parsed {
  title: string;
  titleFrom: number[];
  from: string;
  serves: string;
  time: string;
  ingredients: Placed[];
  steps: Placed[];
  notes: Placed[];
}

const BULLET = /^\s*(?:[•·●○◦▪▫■□☐☑✓✔◆◇★☆*▢►▶]|[-–—](?=\s))\s*/;

// What recipe sites print around a recipe.
const JUNK =
  /^(?:print(?: recipe)?|pin(?: recipe| it)?|save(?: recipe)?|share|rate(?: this)?(?: recipe)?|jump to (?:recipe|video)|advertisement|ad|us customary|metric|(?:\d+(?:\.\d+)?x\s*)+|½x\s*1x\s*2x|scale|deselect all|select all|cook mode.*|prevent your screen.*|keep (?:your )?screen (?:awake|on).*|add to (?:cart|shopping list|collection)|shop ingredients|view on .*|follow us.*|leave a (?:comment|review).*|\d+(?:\.\d+)? from \d+ votes?|\d+ (?:reviews?|comments?|ratings?)|skip to content)\W*$/i;

type Section = 'ingredients' | 'steps' | 'notes' | 'skip';
const SECTIONS: [RegExp, Section][] = [
  [/^(?:the )?ingredients?(?: list)?$/, 'ingredients'],
  [/^(?:what you(?:'|’)?ll need|you(?:'|’)?ll need|you will need|shopping list)$/, 'ingredients'],
  [/^(?:directions?|instructions?|method|steps?|preparation|procedure|how to make(?: it| .{1,40})?|to make|directions? and method)$/, 'steps'],
  [/^(?:notes?|recipe notes?|tips?|cook(?:'|’)?s notes?|chef(?:'|’)?s (?:notes?|tips?)|variations?|storage)$/, 'notes'],
  [/^(?:nutrition(?:al)?(?: facts| information| info)?|equipment|related recipes|you may also like|did you make this recipe)$/, 'skip'],
];

function sectionOf(line: string): Section | null {
  const t = line.toLowerCase().replace(/[^a-z'’ ]+/g, ' ').trim();
  for (const [r, s] of SECTIONS) if (r.test(t)) return s;
  return null;
}

const UNIT =
  '(?:c|cups?|t|tb|tbs|tbsps?|tablespoons?|tsps?|teasps?|teaspoons?|lbs?|pounds?|#|oz|ounces?|g|grams?|kg|ml|l|liters?|litres?|pts?|pints?|qts?|quarts?|gal|gallons?|sticks?|cloves?|cans?|jars?|pkgs?|packages?|packets?|slices?|pinch(?:es)?|dash(?:es)?|handfuls?|bunch(?:es)?|sprigs?|stalks?|heads?|squares?|envelopes?|boxe?s?|bags?|bottles?|drops?|large|small|medium|level|heaping|whole)';
const STARTS_WITH_UNIT = new RegExp(`^${UNIT}(?:\\.|\\b)`, 'i');
const LOOSE_START =
  /^(?:(?:a|one|two|three|few|some|half)\s+)?(?:pinch|dash|handful|sprig|salt\b|pepper\b|juice (?:of|from)|rind (?:of|from)|zest (?:of|from)|oil for|butter for|flour for|garnish)/i;

const VERBS =
  /^(?:then |now |next,? |first,? |meanwhile,? |finally,? |gently |carefully |in an? |in the |to (?:make|serve|assemble) |when |while |once |after |using |with an? |let )|^(?:add|allow|arrange|assemble|bake|baste|beat|blend|boil|braise|break|bring|broil|brown|brush|chill|chop|coat|combine|continue|cook|cool|cover|cream|crush|cut|dice|dip|discard|dissolve|divide|drain|drizzle|drop|dust|fill|flip|fold|form|freeze|fry|garnish|grate|grease|grill|grind|heat|keep|knead|ladle|layer|leave|lay|line|lower|make|marinate|mash|measure|melt|microwave|mix|pack|peel|place|places|poach|pour|preheat|prepare|press|pull|puree|put|reduce|refrigerate|remove|repeat|reserve|rest|return|rinse|roast|roll|rub|saut[eé]|scrape|season|separate|serve|set|shake|shape|sift|simmer|skim|slice|soak|spoon|spread|sprinkle|squeeze|stack|steam|stir|store|strain|taste|tear|thaw|toast|top|toss|transfer|trim|turn|twist|warm|wash|whip|whisk|wrap)\b/i;

/** From 0, surely not an ingredient, to 1, surely one. */
export function ingredientness(line: string): number {
  const { amount, rest } = splitLine(line);
  const long = line.length > 70 ? 0.45 : line.length > 50 ? 0.2 : 0;
  if (/^\d{1,2}[.)]\s/.test(line)) return 0; // "1. Warm the oil"
  if (amount) {
    if (/^(?:min|minute|hour|hr|degree|°|servings?\b)/i.test(rest)) return 0.1;
    return (STARTS_WITH_UNIT.test(rest) ? 0.95 : 0.75) - long;
  }
  if (LOOSE_START.test(line)) return 0.75 - long;
  if (VERBS.test(line)) return 0.1;
  if (/^\?/.test(line)) return 0.8 - long;
  if (/[.!?]$/.test(line) && line.split(/\s+/).length > 4) return 0.15;
  return line.length <= 32 ? 0.45 : 0.25;
}

const DUR = '(?:\\d+(?:\\s*[-–]\\s*\\d+)?\\s*(?:hours?|hrs?|h|minutes?|mins?|m)\\b\\.?\\s*(?:and\\s*)?(?:\\d+\\s*(?:minutes?|mins?|m)\\b\\.?)?)';

function minutesIn(text: string): number {
  let total = 0;
  for (const m of text.matchAll(/(\d+)(?:\s*[-–]\s*\d+)?\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi)) {
    total += Number(m[1]) * (/^h/i.test(m[2]!) ? 60 : 1);
  }
  return total;
}
export function minutesOf(time: string): number | null {
  return minutesIn(time) || null;
}
function writeMinutes(n: number): string {
  const h = Math.floor(n / 60);
  const m = n % 60;
  return [h ? `${h} hr` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

interface Facts {
  serves?: string;
  total?: number;
  prep?: number;
  cook?: number;
  bare?: number;
}

/** Takes "Prep Time: 10 mins, Yield: 12 pancakes" apart, if that is all the line says. */
function readFacts(line: string, known: Facts): boolean {
  let left = ` ${line} `;
  const facts: Facts = {};
  const take = (r: RegExp, keep: (m: RegExpMatchArray) => void) => {
    const m = left.match(r);
    if (!m) return;
    keep(m);
    left = left.replace(m[0], ' ');
  };
  take(new RegExp(`\\btotal(?: time)?\\s*[:.]?\\s*(${DUR})`, 'i'), (m) => (facts.total = minutesIn(m[1]!)));
  take(new RegExp(`\\b(?:prep(?:aration)?|active)(?: time)?\\s*[:.]?\\s*(${DUR})`, 'i'), (m) => (facts.prep = minutesIn(m[1]!)));
  take(new RegExp(`\\b(?:cook(?:ing)?|bak(?:e|ing))(?: time)\\s*[:.]?\\s*(${DUR})`, 'i'), (m) => (facts.cook = minutesIn(m[1]!)));
  take(/\b(?:servings?|serves|yields?|makes)\s*[:.]?\s*(?:about\s+)?(\d+(?:\s*(?:-|–|to)\s*\d+)?(?:\s+(?:dozen\s+)?(?!prep|cook|total|servings?|people|persons?|serves|min|hour|hr)[a-z]{3,}(?:\s+(?:loaves|bars|cookies|rolls|muffins))?)?)/i, (m) => (facts.serves = m[1]!.trim()));
  take(/\b(\d+(?:\s*(?:-|–|to)\s*\d+)?)\s+(?:servings?|people|persons?)\b/i, (m) => (facts.serves ??= m[1]!.trim()));
  if (left.trim().length < line.trim().length || /^\W*\d/.test(line)) {
    take(new RegExp(`(?:^|[\\s·|,])(${DUR})\\s*$`, 'i'), (m) => (facts.bare = minutesIn(m[1]!)));
  }
  const all = left.replace(/\b(?:servings?|people|persons?|time|level|easy|medium|difficulty|course|cuisine)\b/gi, '').replace(/[^a-z0-9]+/gi, '').length === 0;
  if (all) Object.assign(known, facts);
  return all;
}

const SMALL = /^(?:a|an|and|as|at|by|for|from|in|of|on|or|the|to|with)$/i;
export function tidyTitle(text: string): string {
  let t = text.replace(BULLET, '').replace(/[\s.:,;-]+$/, '').replace(/\s+/g, ' ').trim();
  if (t.length > 3 && t === t.toUpperCase()) {
    t = t
      .toLowerCase()
      .split(' ')
      .map((w, i) => (i && SMALL.test(w) ? w : w.replace(/\p{L}/u, (c) => c.toUpperCase())))
      .join(' ');
  }
  return t;
}

/** One sentence a step, with very short ones kept beside the one before. */
function sentences(p: Placed): Placed[] {
  const parts = p.text.split(/(?<=[a-z)\d°”"][.!])\s+(?=[A-Z])/);
  const out: string[] = [];
  for (const s of parts) {
    // "Mr. Smith", "9 in. pan" and "approx. 5" don't end a sentence.
    const last = out[out.length - 1];
    if (last !== undefined && (/\b(?:approx|in|tsp|tbsp|tbs|oz|lb|lbs|min|mins|hr|hrs|pkg|mr|mrs|dr|no)\.$/i.test(last) || s.length < 18 || last.length < 18)) out[out.length - 1] = `${last} ${s}`;
    else out.push(s);
  }
  return out.map((text) => ({ text, from: p.from }));
}

function buildSteps(lines: { text: string; at: number }[]): Placed[] {
  const numbered = lines.filter((l) => /^(?:step\s*)?\d{1,2}\s*[.):]\s*\S|^step\s*\d+/i.test(l.text)).length >= 2;
  const steps: Placed[] = [];
  let fresh = true;
  for (const { text, at } of lines) {
    const number = text.match(/^(?:step\s*)?(\d{1,2})\s*[.):]\s+|^step\s*\d+\s*[.):]?\s*/i) ?? (numbered ? text.match(/^\d{1,2}\s*[.):]\s*/) : null);
    const alone = /^(?:step\s*)?\d{1,2}[.)]?$/i.test(text);
    if (alone && (numbered || fresh || /[.!]$/.test(steps[steps.length - 1]?.text ?? '.'))) {
      fresh = true;
      continue;
    }
    const words = number ? text.slice(number[0].length) : text;
    const last = steps[steps.length - 1];
    const open = last && !/[.!?:]["”)]?$/.test(last.text);
    const heading = /^[^.!?]{2,50}:$/.test(words);
    if (last && !number && !heading && !fresh && (open || /^[a-z(]/.test(words) || numbered) && !last.text.endsWith(':')) {
      if (/[a-z]-$/.test(last.text) && /^[a-z]/.test(words)) last.text = last.text.slice(0, -1) + words;
      else last.text += ` ${words}`;
      last.from.push(at);
    } else {
      steps.push({ text: words, from: [at] });
    }
    fresh = false;
  }
  if (numbered) return steps;
  // Without numbers, a card's block of text is one paragraph: a sentence a step.
  return steps.flatMap((s) => (s.text.length > 70 || steps.length === 1 ? sentences(s) : [s]));
}

export function parseRecipe(input: (SourceLine | string)[]): Parsed {
  const lines = input.map((l) => (typeof l === 'string' ? { text: l } : l) as SourceLine);
  const out: Parsed = { title: '', titleFrom: [], from: '', serves: '', time: '', ingredients: [], steps: [], notes: [] };
  const facts: Facts = {};
  const body: { text: string; at: number; section: Section | null }[] = [];
  let section: Section | null = null;
  let headed = false;

  lines.forEach((line, at) => {
    const raw = line.text.replace(/\s+/g, ' ').trim();
    const text = raw.replace(BULLET, '').trim();
    if (!text || JUNK.test(text)) return;
    const s = sectionOf(text);
    if (s) {
      section = s;
      headed = true;
      return;
    }
    if (section === 'skip') return;
    // "Ingredients: flour, sugar" and "Directions: Mix well." on one line.
    const inline = text.match(/^(ingredients|directions|instructions|method|notes?|tips?)\s*:\s+(.{3,})$/i);
    if (inline) {
      section = sectionOf(inline[1]!);
      headed = true;
      body.push({ text: inline[2]!, at, section });
      return;
    }
    if (!out.title) {
      if (readFacts(text, facts)) return;
      if (splitLine(text).amount && ingredientness(text) > 0.7 && !headed) {
        body.push({ text, at, section });
        return;
      }
      // "Buttermilk Pancakes   Serves 4 · 25 minutes", all along the top of a card.
      const top = text.match(/^(.{3,}?)[\s,(–-]+((?:serves|makes|yields?)[\s:]+\d.*)$/i);
      if (top) {
        const about = top[2]!.replace(/^(\D+\d+)\s?[.,]\s?(?=\d)/, '$1 · ');
        if (readFacts(about, facts)) {
          out.title = tidyTitle(top[1]!);
          out.titleFrom = [at];
          return;
        }
      }
      const who = text.match(/^(.{3,}?)\s*\(([^)\d]{2,40})\)?$/);
      out.title = tidyTitle(who ? who[1]! : text);
      out.titleFrom = [at];
      if (who) out.from = who[2]!.trim();
      return;
    }
    if (line.sameRow && out.titleFrom.includes(at - 1) && !out.from && !splitLine(text).amount) {
      out.from = text.replace(/^\(|\)$/g, '').trim();
      return;
    }
    if (readFacts(text, facts)) return;
    body.push({ text, at, section });
  });

  // Words between the title and the recipe: who it is from, or a few words about it.
  const start = body.findIndex((b) => b.section === 'ingredients' || b.section === 'steps' || (!headed && (ingredientness(b.text) > 0.6 || VERBS.test(b.text))));
  let lead = start < 0 ? [] : body.splice(0, start);
  const by = lead.findIndex((l) => /^(?:(?:recipe )?(?:from|by|courtesy of)\b|source\s*:|author\s*:|an? (?:favou?rite )?recipe (?:of|from|by)\b)/i.test(l.text));
  if (by >= 0 && !out.from) {
    let name = lead[by]!.text.replace(/^(?:(?:recipe )?(?:from|by|courtesy of)|source|author|an? (?:favou?rite )?recipe (?:of|from|by))\b\s*:?\s*/i, '').trim();
    let used = 1;
    if (!name && lead[by + 1]) {
      name = lead[by + 1]!.text;
      used = 2;
    }
    out.from = name;
    lead = lead.filter((_, i) => i < by || i >= by + used);
  }

  const stepLines: { text: string; at: number }[] = [];
  const loose: Placed[] = lead.map((l) => ({ text: l.text, from: [l.at] }));
  let inSteps = false;
  body.forEach((b) => {
    if (b.section === 'notes') return void loose.push({ text: b.text, from: [b.at] });
    if (b.section === 'steps') return void stepLines.push(b);
    if (b.section === 'ingredients') {
      const last = out.ingredients[out.ingredients.length - 1];
      // A long ingredient that ran on to a second line.
      if (last && /^[a-z(]/.test(b.text) && !splitLine(b.text).amount && !STARTS_WITH_UNIT.test(b.text) && !/^(?:salt|pepper|oil|butter|water)\b/i.test(b.text) && /(?:,|\band|\bor|\bof|\bfor|\bin|-)$|\([^)]*$/i.test(last.text)) {
        last.text += ` ${b.text}`;
        last.from.push(b.at);
      } else out.ingredients.push({ text: b.text, from: [b.at] });
      return;
    }
    // No headings: ingredients come first and look like it, then the steps.
    const score = ingredientness(b.text);
    const before = stepLines[stepLines.length - 1]?.text ?? '';
    const runsOn = inSteps && !/[.!?:]$/.test(before) && before.length > 25;
    if (!inSteps && (VERBS.test(b.text) || score < 0.3)) inSteps = true;
    else if (inSteps && !runsOn && score >= 0.9 && b.text.length < 45 && !/[.]$/.test(b.text)) inSteps = false;
    if (inSteps) stepLines.push(b);
    else out.ingredients.push({ text: b.text, from: [b.at] });
  });
  out.steps = buildSteps(stepLines);
  out.notes = loose;

  out.serves = facts.serves ?? '';
  const total = facts.total ?? ((facts.prep ?? 0) + (facts.cook ?? 0) || facts.bare || 0);
  out.time = total ? writeMinutes(total) : '';
  return out;
}

const GUESSES: [RegExp, Kind][] = [
  [/\b(?:pancakes?|waffles?|omelett?es?|granola|oatmeal|french toast|frittata|breakfast|crepes?|scrambled eggs?|hash browns?)\b/, 'Breakfast'],
  [/\b(?:soups?|stews?|chowder|chili|bisque|gumbo|broth|minestrone)\b/, 'Soup'],
  [/\b(?:cakes?|cupcakes?|cookies?|brownies?|pies?|tarts?|cobbler|crisp|crumble|pudding|fudge|frosting|ice cream|sherbet|cheesecake|candy|toffee|caramels?|snaps|shortbread|custard|dessert|donuts?|doughnuts?|icing|macaroons?|jello)\b/, 'Dessert'],
  [/\b(?:bread|rolls?|biscuits?|buns?|muffins?|cornbread|bagels?|focaccia|scones?|tortillas?|breadsticks?|pizza dough|gingerbread)\b/, 'Bread'],
  [/\b(?:salads?|slaw|coleslaw|side|mashed potatoes|green beans|roasted (?:vegetables|carrots|potatoes))\b/, 'Salad or side'],
  [/\b(?:smoothies?|lemonade|punch|cocoa|hot chocolate|tea|coffee|juice|shakes?|eggnog|cider)\b/, 'Drink'],
  [/\b(?:dips?|salsa|guacamole|hummus|popcorn|trail mix|nachos|jerky|crackers?|snacks?|bars?)\b/, 'Snack'],
  [/\b(?:chicken|beef|pork|turkey|salmon|fish|shrimp|steaks?|meatloaf|meatballs?|casserole|lasagna|spaghetti|pasta|tacos?|enchiladas?|burgers?|roast|curry|stir[- ]fry|pizza|fajitas?|ribs|tofu|sandwich(?:es)?|macaroni|risotto|noodles)\b/, 'Main dish'],
];
/** What a recipe most likely is, going by its name. "Chicken pot pie" is no dessert. */
export function guessKind(title: string): Kind | undefined {
  const t = title.toLowerCase();
  if (/\b(?:pot pies?|shepherd.?s pie|cottage pie|pizza pie|crab cakes?|fish cakes?)\b/.test(t)) return 'Main dish';
  if (/\b(?:beef|chicken|pork) (?:stew|soup|chili)\b/.test(t)) return 'Soup';
  // The last word that says something counts most: "Banana Bread Pudding".
  let best: { at: number; kind: Kind } | undefined;
  for (const [r, kind] of GUESSES) for (const m of t.matchAll(new RegExp(r, 'g'))) if (!best || m.index > best.at) best = { at: m.index, kind };
  return best?.kind;
}

/** For pasted text, where nothing has to be checked against a photo. */
export function parseText(text: string): Parsed {
  return parseRecipe(text.split(/\r?\n/));
}
