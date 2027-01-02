'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@finnit/ui/components/ui/button';
import { Card } from '@finnit/ui/components/ui/card';
import { toast } from '@finnit/ui/components/ui/toaster';

import {
  keepPeriodDates,
  periodDatesErrorMessage,
  type StatementDatesOffer,
} from '@finnit/core/accounts/card-period-dates';
import { PeriodDatesDialog } from '@/components/accounts/period-dates-dialog';
import { gql } from '@/lib/graphql/client';
import { useLocalizer } from '@/lib/i18n/client';

/**
 * The statement closes on another day than its period: use its dates
 * ("Cambiar fechas" filled in with them) or leave the period's, which stops
 * asking. The page reloads the card's dates after either.
 */
export function StatementDatesOfferCard({
  offer,
}: {
  offer: StatementDatesOffer;
}) {
  const td = useTranslations('cards.period.dates');
  const { t } = useLocalizer();
  const router = useRouter();
  const [changing, setChanging] = React.useState(false);
  const [keeping, setKeeping] = React.useState(false);

  async function keep() {
    setKeeping(true);
    try {
      await keepPeriodDates(offer, gql);
      toast.success(td('offer.kept'));
      router.refresh();
    } catch (error) {
      toast.error(td('failed'), {
        description: periodDatesErrorMessage(error, t),
      });
    } finally {
      setKeeping(false);
    }
  }

  return (
    <Card className="gap-3 rounded-[20px] p-5">
      <h2 className="text-sm font-semibold text-on-background">
        {td('offer.title')}
      </h2>
      <p className="text-sm text-on-surface-variant">{offer.text}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={keeping} onClick={() => setChanging(true)}>
          {td('offer.change')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={keeping}
          onClick={() => void keep()}
        >
          {td('offer.keep')}
        </Button>
      </div>
      {changing ? (
        <PeriodDatesDialog
          target={offer.target}
          initial={offer.proposed}
          onClose={() => setChanging(false)}
          onSaved={() => {
            setChanging(false);
            router.refresh();
          }}
        />
      ) : null}
    </Card>
  );
}
