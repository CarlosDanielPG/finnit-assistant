/**
 * Loose-word search ("netflix dic" finds "Netflix · 12 dic"): every typed
 * word must be somewhere in the texts, in any order, ignoring case, accents
 * and punctuation. Shared by the apps' pickers, the API and the device.
 */

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const wordsOf = (text: string): string[] =>
  fold(text)
    // An amount is one word: "1500" finds "$1,500.00" and "1'250,000".
    .replace(/(\d)[,'’](?=\d{3})/g, '$1')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Shorter words must start a word: "dic" is December, not "medico". */
const MIN_INSIDE = 4;

const MONTHS = [
  'enero january',
  'febrero february',
  'marzo march',
  'abril april',
  'mayo may',
  'junio june',
  'julio july',
  'agosto august',
  'septiembre september',
  'octubre october',
  'noviembre november',
  'diciembre december',
];

/** "dic" or "dec" in a text is found by the whole month, or part of it. */
const isMonth = (word: string, token: string): boolean =>
  word.length === 3 &&
  token.startsWith(word) &&
  MONTHS.some((names) => names.split(' ').some((n) => n.startsWith(token)));

/** An empty search matches everything. */
export function matchesWords(
  query: string,
  ...texts: (string | null | undefined)[]
): boolean {
  const typed = wordsOf(query);
  if (typed.length === 0) return true;
  const words = texts.flatMap((text) => (text ? wordsOf(text) : []));
  return typed.every((token) =>
    words.some(
      (word) =>
        word.startsWith(token) ||
        isMonth(word, token) ||
        (token.length >= MIN_INSIDE && word.includes(token)),
    ),
  );
}

/** What a day is found by: "12 diciembre december". `day` is date-only (UTC). */
export function dayWords(day: Date): string {
  return `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
}

/** Whether a movement answers a search: by its texts, day or amount. */
export function movementMatches(
  query: string,
  movement: {
    texts: (string | null | undefined)[];
    day: Date;
    amount: number;
  },
): boolean {
  return matchesWords(
    query,
    ...movement.texts,
    dayWords(movement.day),
    movement.amount.toFixed(2),
  );
}
