import * as React from 'react';
import { useQuery } from 'urql';

import {
  CARD_PERIODS_PAGE,
  CARD_PERIODS_QUERY,
  type ApiCardPeriod,
  type CardPeriodsResult,
} from '@finnit/core/accounts/card-period';

import { useOnTransactionsChanged } from '@/lib/transactions/events';

/** A credit card's latest cycles, kept up to date; null until they load (or for other accounts). */
export function useCardPeriods(
  accountId: string,
  isCredit: boolean,
): ApiCardPeriod[] | null {
  const [{ data }, refetch] = useQuery<CardPeriodsResult>({
    query: CARD_PERIODS_QUERY,
    variables: { accountId, first: CARD_PERIODS_PAGE, after: null },
    pause: !isCredit,
  });
  useOnTransactionsChanged(() => {
    if (isCredit) refetch({ requestPolicy: 'network-only' });
  });
  return React.useMemo(
    () => data?.creditCardPeriods.edges.map((e) => e.node) ?? null,
    [data],
  );
}
