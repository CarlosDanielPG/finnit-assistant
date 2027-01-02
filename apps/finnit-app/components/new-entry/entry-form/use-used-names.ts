import * as React from 'react';

import {
  ENTRY_NAMES_QUERY,
  type EntryNamesResult,
} from '@finnit/core/new-entry/entry-names';
import type { EntryDraft } from '@finnit/core/new-entry/form';

import { useGql } from '@/lib/graphql/runner';

/** The names already given to expenses or income (on the device offline); none if it fails. */
export function useUsedNames(type: EntryDraft['type']): string[] {
  const gql = useGql();
  const [names, setNames] = React.useState<string[]>([]);
  React.useEffect(() => {
    let live = true;
    gql<EntryNamesResult>(ENTRY_NAMES_QUERY, { type })
      .then((data) => live && setNames(data.entryNames))
      .catch(() => live && setNames([]));
    return () => {
      live = false;
    };
  }, [type, gql]);
  return names;
}
