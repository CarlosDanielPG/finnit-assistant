'use client';

import * as React from 'react';

import { gql } from '@/lib/graphql/client';
import {
  ENTRY_NAMES_QUERY,
  type EntryNamesResult,
} from '@finnit/core/new-entry/entry-names';
import type { EntryDraft } from '@finnit/core/new-entry/form';

/** The names already given to expenses or income; none if it fails. */
export function useUsedNames(type: EntryDraft['type']): string[] {
  const [names, setNames] = React.useState<string[]>([]);
  React.useEffect(() => {
    let live = true;
    gql<EntryNamesResult>(ENTRY_NAMES_QUERY, { type })
      .then((data) => live && setNames(data.entryNames))
      .catch(() => live && setNames([]));
    return () => {
      live = false;
    };
  }, [type]);
  return names;
}
