import type { Kind } from '../core/types.ts';

const PATHS = {
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20.5 20.5',
  plus: 'M12 5v14M5 12h14',
  camera: 'M4 8.5h3.2L8.8 6h6.4l1.6 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1ZM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  photos: 'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 18M15.5 9.5h.01',
  paste: 'M9 4h6v3H9zM9 5.5H6V20h12V5.5h-3M9 12h6M9 15.5h4',
  pencil: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19 4 20ZM14 6.5l3.5 3.5',
  heart: 'M12 19.5S4 15 4 9.3A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 8 1.9c0 5.7-8 10.2-8 10.2Z',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2',
  people: 'M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M15.5 5.8a3 3 0 0 1 0 5.5M17 14.3c2 .6 3.5 2.3 3.5 4.7',
  share: 'M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  check: 'M5 12.5 10 17.5 19.5 7',
  close: 'M6 6l12 12M18 6 6 18',
  basket: 'M3.5 10h17l-1.8 9.5H5.3L3.5 10ZM8 10l3-6M16 10l-3-6M9.5 13.5v3M14.5 13.5v3',
  cards: 'M4 9.5h16V20H4zM6 9.5V7h12v2.5M8 7V4.5h8V7M9.5 14h5',
  box: 'M4 4.5h16V9H4zM5.5 9v10.5h13V9M9.5 13h5',
  timer: 'M12 20.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM12 9v4l2 1.5M10 2.5h4',
  minus: 'M5 12h14',
  turn: 'M19 12a7 7 0 1 1-2.2-5.1M19.5 3.5v4.5H15',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  save: 'M12 4v11M8 11.5l4 4 4-4M5 19.5h14',
  open: 'M12 15.5v-11M8 8l4-4 4 4M5 19.5h14',
  phone: 'M7.5 3h9v18h-9zM11 18h2',
  flame: 'M12 21c-3.6 0-6-2.3-6-5.6C6 11 10 9.5 10.5 3.5c3 1.5 4 4 4 6 .8-.4 1.2-1.2 1.3-2.2 1.5 1.7 2.2 4 2.2 6.5C18 18 15.6 21 12 21Z',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, filled = false }: { name: IconName; filled?: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

// One small drawing for each kind of recipe, for cards without a photo.
const DRAWINGS: Record<Kind | 'Any', string> = {
  Any: 'M12 20h40M16 20v22a6 6 0 0 0 6 6h20a6 6 0 0 0 6-6V20M8 26h8M48 26h8M22 14c0-3 3-3 3-6M32 14c0-3 3-3 3-6M42 14c0-3 3-3 3-6',
  Breakfast: 'M26 48a18 18 0 1 0 0-36 18 18 0 0 0 0 36ZM42 38l16 12M17 27c0-5 5-7 9-6s8 3 8 8-5 9-10 8-7-4-7-10ZM25 32a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  'Main dish': 'M10 44h44M14 44a18 18 0 0 1 36 0M32 26v-4M29 20a3 3 0 1 0 6 0 3 3 0 0 0-6 0M8 50h48M22 40a10 10 0 0 1 7-8',
  Soup: 'M8 30h48a24 20 0 0 1-15 18.5V52H23v-3.5A24 20 0 0 1 8 30ZM24 24c0-4 4-4 4-9M36 24c0-4 4-4 4-9',
  'Salad or side': 'M8 32h48c0 10-7 18-16 18H24C15 50 8 42 8 32ZM14 32c-2-8 5-12 9-8 0-8 11-10 13-2 5-6 14-1 11 10M27 32c0-5 4-8 9-10',
  Bread: 'M10 30c-3-9 4-14 12-14h20c8 0 15 5 12 14-1 3-4 4-4 4v14H14V34s-3-1-4-4ZM24 24l-3 6M33 24l-3 6M42 24l-3 6',
  Dessert: 'M8 34 44 16c6 0 12 6 12 14v4H8ZM8 34v14h48V34M8 41h48M42 16c0-4 5-5 6-8M44 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  Snack: 'M32 52a20 20 0 0 1-20-20c0-10 7-18 16-19.5-1 5 3 8 7 7 0 5 4 8 8 7 1 4 4 6 9 5.5C52 43 43 52 32 52ZM25 28h.01M34 34h.01M25 40h.01M39 42h.01M20 34h.01',
  Drink: 'M18 14h28l-4 38H22L18 14ZM20 26h24M36 14l5-9h7M27 34h6v6h-6z',
};

export function Drawing({ kind }: { kind: Kind | undefined }) {
  return (
    <svg className="drawing" viewBox="0 0 64 60" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={DRAWINGS[kind ?? 'Any']} />
    </svg>
  );
}

/** A drawer pulled open, with cards standing in it. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M13 9h22v18H13z" fill="#fffefa" stroke="#1f2b26" strokeWidth="2" />
      <path d="M13 14.5h22" stroke="#d0342c" strokeWidth="2" />
      <path d="M17 19h14M17 23h9" stroke="#8fb4d4" strokeWidth="1.8" />
      <path d="M5 24h38v16H5z" fill="#2f7a5b" stroke="#1f2b26" strokeWidth="2" strokeLinejoin="round" />
      <path d="M19 32h10" stroke="#fffefa" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
