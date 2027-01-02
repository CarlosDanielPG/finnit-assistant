import * as React from 'react';
import { useTranslations } from 'use-intl';

import { keepPeriodDates, periodDatesErrorMessage, type StatementDatesOffer } from '@finnit/core/accounts/card-period-dates';
import { Button } from '@finnit/ui-native/components/ui/button';
import { Card } from '@finnit/ui-native/components/ui/card';
import { Text } from '@finnit/ui-native/components/ui/text';
import { TwView } from '@finnit/ui-native/lib/tw';

import { PeriodDatesSheet } from '@/components/accounts/period-dates-sheet';
import { toastError, toastSaved } from '@/lib/feedback/toasts';
import { useGql } from '@/lib/graphql/runner';
import { useLocalizer } from '@/lib/i18n/i18n-provider';
import { emitTransactionsChanged } from '@/lib/transactions/events';

/**
 * The statement closes on another day than its period: use its dates
 * ("Cambiar fechas" filled in with them) or leave the period's, which stops
 * asking.
 */
export function StatementDatesOfferCard({ offer, onChanged }: { offer: StatementDatesOffer; onChanged: () => void }) {
  const td = useTranslations('cards.period.dates');
  const { t } = useLocalizer();
  const gql = useGql();
  const [changing, setChanging] = React.useState(false);
  const [keeping, setKeeping] = React.useState(false);

  async function keep() {
    setKeeping(true);
    try {
      await keepPeriodDates(offer, gql);
      toastSaved(td('offer.kept'), t);
      onChanged();
      emitTransactionsChanged();
    } catch (error) {
      toastError(td('failed'), error, t, periodDatesErrorMessage);
    } finally {
      setKeeping(false);
    }
  }

  return (
    <Card className="gap-3">
      <Text weight="bold" className="text-sm">
        {td('offer.title')}
      </Text>
      <Text className="text-sm text-on-surface-variant">{offer.text}</Text>
      <TwView className="flex-row flex-wrap gap-2">
        <Button size="sm" label={td('offer.change')} disabled={keeping} onPress={() => setChanging(true)} />
        <Button size="sm" variant="outline" label={td('offer.keep')} disabled={keeping} onPress={() => void keep()} />
      </TwView>
      {changing ? (
        <PeriodDatesSheet
          target={offer.target}
          initial={offer.proposed}
          onClose={() => setChanging(false)}
          onSaved={() => {
            setChanging(false);
            onChanged();
          }}
        />
      ) : null}
    </Card>
  );
}
