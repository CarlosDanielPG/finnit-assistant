/**
 * The rows of a picker's list (the mobile Select): the options under their
 * group's heading as given or, while searching, one list with the best
 * matches first (`rankOptions`, the web Combobox's search) and each one's
 * group as its second line. Their heights are fixed, so the list can open
 * right at the chosen option.
 */
import { normalizeSearch, rankOptions } from '../text/option-search';

export interface SelectRowOption {
  value: string;
  label: string;
  /** A second line (also searched). */
  hint?: string;
  /** Heading it goes under (e.g. the parent category); also searched. */
  group?: string;
  /** Other words that find it. */
  keywords?: string[];
}

export type SelectRow<T extends SelectRowOption> =
  | { kind: 'heading'; key: string; label: string }
  | { kind: 'option'; key: string; option: T; hint: string | null };

export function selectRows<T extends SelectRowOption>(
  options: ReadonlyArray<T>,
  query: string,
): SelectRow<T>[] {
  const row = (option: T, hint: string | undefined): SelectRow<T> => ({
    kind: 'option',
    key: `o:${option.value}`,
    option,
    hint: hint || null,
  });
  if (normalizeSearch(query)) {
    const searched = options.map((option) => ({
      label: option.label,
      group: option.group,
      keywords: [...(option.keywords ?? []), option.hint ?? ''],
      option,
    }));
    return rankOptions(searched, query).map(({ option }) =>
      row(
        option,
        option.hint ??
          (option.group !== option.label ? option.group : undefined),
      ),
    );
  }
  // Options of a group go together, in the order the groups first appear.
  const groups = new Map<string | undefined, T[]>();
  for (const option of options) {
    const group = groups.get(option.group);
    if (group) group.push(option);
    else groups.set(option.group, [option]);
  }
  return [...groups].flatMap(([group, items]) => [
    ...(group
      ? [{ kind: 'heading' as const, key: `g:${group}`, label: group }]
      : []),
    ...items.map((option) => row(option, option.hint)),
  ]);
}

const HEADING_HEIGHT = 36;
const OPTION_HEIGHT = 48;
const HINT_OPTION_HEIGHT = 60;

/** A row's height; the text grows with the system's font size. */
export function selectRowHeight(
  row: SelectRow<SelectRowOption>,
  fontScale = 1,
): number {
  const base =
    row.kind === 'heading'
      ? HEADING_HEIGHT
      : row.hint
        ? HINT_OPTION_HEIGHT
        : OPTION_HEIGHT;
  return Math.round(base * Math.max(1, fontScale));
}

/** Where each row starts, and at the end the height of them all. */
export function selectRowOffsets(
  rows: ReadonlyArray<SelectRow<SelectRowOption>>,
  fontScale = 1,
): number[] {
  const offsets = [0];
  for (const row of rows) {
    offsets.push(offsets.at(-1)! + selectRowHeight(row, fontScale));
  }
  return offsets;
}

/**
 * How far to scroll for the chosen option to show in the middle of a list
 * `viewport` high, never past its ends. 0 without a choice.
 */
export function openingOffset(
  rows: ReadonlyArray<SelectRow<SelectRowOption>>,
  offsets: ReadonlyArray<number>,
  value: string | null | undefined,
  viewport: number,
): number {
  const index = rows.findIndex(
    (row) => row.kind === 'option' && row.option.value === value,
  );
  if (index < 0) return 0;
  const middle = (offsets[index]! + offsets[index + 1]!) / 2;
  const last = Math.max(0, offsets.at(-1)! - viewport);
  return Math.min(last, Math.max(0, middle - viewport / 2));
}
