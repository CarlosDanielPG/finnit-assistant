/**
 * "Nuevo movimiento"'s name field offers the names the user already used:
 * the form asks for them once (`entryNames`, answered on the device
 * offline) and filters them here while typing.
 */
import { normalizeSearch, rankOptions } from '../text/option-search';

export const ENTRY_NAMES_QUERY = `query EntryNames($type: TransactionType!) { entryNames(type: $type) }`;

export interface EntryNamesResult {
  entryNames: string[];
}

const SHOWN = 4;

/**
 * The names to offer for what's typed, best match first (ties: the most
 * used). None before typing, nor once a name is written whole.
 */
export function matchingNames(
  names: ReadonlyArray<string>,
  typed: string,
  limit = SHOWN,
): string[] {
  const wanted = normalizeSearch(typed);
  if (!wanted || names.includes(typed.trim())) return [];
  return rankOptions(
    names.map((label) => ({ label })),
    typed,
  )
    .slice(0, limit)
    .map((option) => option.label);
}
