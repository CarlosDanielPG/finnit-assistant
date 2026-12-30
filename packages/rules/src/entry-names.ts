/**
 * The names the user already gave to their expenses or income, for the
 * new-entry form to offer while typing. Shared by the API (`entryNames`)
 * and the device's offline resolver, so both answer the same.
 */
import { normalizeText } from './parse-utils';

/** Past movements looked at. */
export const ENTRY_NAME_DAYS = 365;
/** Names kept: the form filters them as the user types. */
export const MAX_ENTRY_NAMES = 300;

export interface NamedMovement {
  /** The name of this movement alone, if any. */
  aliasName: string | null;
  /** The shown name of its automatic name, if any. */
  aliasDisplayName: string | null;
  merchantName: string | null;
  /** Typed by hand (not read from a bank, a statement or a screenshot). */
  manual: boolean;
  /** When it happened, comparable as text. */
  date: string;
}

/** What the user called it; null for a bank's text nobody renamed. */
export function entryNameOf(movement: NamedMovement): string | null {
  return (
    movement.aliasName?.trim() ||
    movement.aliasDisplayName?.trim() ||
    (movement.manual ? movement.merchantName?.trim() : '') ||
    null
  );
}

/**
 * The names, most used first (ties: the one used last). The same name with
 * other capitals or accents is one, written as it was last.
 */
export function usedEntryNames(
  movements: NamedMovement[],
  limit = MAX_ENTRY_NAMES,
): string[] {
  const names = new Map<
    string,
    { name: string; count: number; last: string }
  >();
  for (const movement of movements) {
    const name = entryNameOf(movement);
    if (!name) continue;
    const key = normalizeText(name) || name;
    const known = names.get(key);
    if (!known) {
      names.set(key, { name, count: 1, last: movement.date });
      continue;
    }
    known.count += 1;
    if (movement.date > known.last) {
      known.last = movement.date;
      known.name = name;
    }
  }
  return [...names.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.last.localeCompare(a.last) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map((entry) => entry.name);
}
