// Finds the times in a step, so that a tap can start a timer.

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, half: 0.5 };
const NUM = '(?:\\d+\\s*[½¼¾]|\\d+(?:\\.\\d+)?|[½¼¾]|\\b(?:half an|an?|one|two|three|four|five|ten|fifteen|twenty|thirty)\\b)';
const FIND = new RegExp(`(${NUM})(?:\\s*(?:-|–|—|to|or)\\s*(${NUM}))?[ -]*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b(?:\\s*(?:and\\s+)?(\\d+)\\s*(minutes?|mins?)\\b)?`, 'gi');

export interface Found {
  /** The words in the step, such as "55 to 60 minutes". */
  text: string;
  at: number;
  /** The shorter end of a range: better to look early. */
  seconds: number;
}

function value(t: string): number {
  const s = t.trim().toLowerCase();
  if (s === 'half an') return 0.5;
  if (s in WORDS) return WORDS[s]!;
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*([½¼¾])?$/);
  return m ? Number(m[1] ?? 0) + (m[2] ? { '½': 0.5, '¼': 0.25, '¾': 0.75 }[m[2]]! : 0) : NaN;
}

export function timesIn(step: string): Found[] {
  const found: Found[] = [];
  for (const m of step.matchAll(FIND)) {
    const unit = /^h/i.test(m[3]!) ? 3600 : /^m/i.test(m[3]!) ? 60 : 1;
    // "a minute or two" and "each minute" are not worth a timer.
    if (/^(?:an?)$/i.test(m[1]!.trim()) && unit < 3600) continue;
    const seconds = Math.round(value(m[1]!) * unit + (m[4] ? Number(m[4]) * 60 : 0));
    if (seconds >= 20 && seconds <= 24 * 3600) found.push({ text: m[0].trim(), at: m.index, seconds });
  }
  return found;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
