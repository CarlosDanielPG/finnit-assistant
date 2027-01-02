import * as React from 'react';
import { useTranslations } from 'use-intl';

import {
  PERIOD_SCOPES,
  periodDatesErrorMessage,
  periodDatesProblem,
  periodDatesProblemText,
  resetPeriodDates,
  samePeriodDates,
  savePeriodDates,
  type PeriodDatesForm,
  type PeriodDatesTarget,
} from '@finnit/core/accounts/card-period-dates';
import type { DayKey } from '@finnit/core/finance/dates';
import { Button } from '@finnit/ui-native/components/ui/button';
import { DatePicker } from '@finnit/ui-native/components/ui/date-picker';
import { Segmented } from '@finnit/ui-native/components/ui/segmented';
import { Sheet } from '@finnit/ui-native/components/ui/sheet';
import { Text } from '@finnit/ui-native/components/ui/text';
import { TwView } from '@finnit/ui-native/lib/tw';

import { toastSaved } from '@/lib/feedback/toasts';
import { useGql } from '@/lib/graphql/runner';
import { useLocalizer } from '@/lib/i18n/i18n-provider';
import { emitTransactionsChanged } from '@/lib/transactions/events';
import { requestWidgetSync } from '@/lib/widget/sync';

/**
 * "Cambiar fechas" of a credit card's period (the web's PeriodDatesDialog):
 * its cut-off and payment date, only for it or also for the following ones,
 * and "Volver a las fechas normales" when it has its own. `initial` fills it
 * in with other dates (a statement's). Mounted while open.
 */
export function PeriodDatesSheet({
  target,
  initial,
  onClose,
  onSaved,
}: {
  target: PeriodDatesTarget;
  initial?: PeriodDatesForm;
  onClose: () => void;
  /** With the period's cut-off now. */
  onSaved: (statementDate: DayKey) => void;
}) {
  const td = useTranslations('cards.period.dates');
  const { t, locale } = useLocalizer();
  const gql = useGql();
  const [form, setForm] = React.useState<PeriodDatesForm>(
    initial ?? { statementDate: target.statementDate, paymentDueDate: target.paymentDueDate, scope: 'period' },
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const problem = periodDatesProblem(form, target);
  const change = (patch: Partial<PeriodDatesForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setError(null);
  };

  async function run(action: () => Promise<DayKey>, done: string) {
    setSaving(true);
    setError(null);
    try {
      const cut = await action();
      toastSaved(done, t);
      onSaved(cut);
      emitTransactionsChanged();
      requestWidgetSync();
    } catch (cause) {
      setError(periodDatesErrorMessage(cause, t));
      setSaving(false);
    }
  }

  const message = error ?? (problem ? periodDatesProblemText(problem, t) : null);

  return (
    <Sheet
      open
      onOpenChange={(next) => !next && !saving && onClose()}
      title={td('title')}
      description={td('description')}
      closeLabel={t('common.close')}
      footer={
        <TwView className="gap-2">
          <Button
            label={saving ? td('saving') : td('save')}
            disabled={saving || problem !== null || samePeriodDates(form, target)}
            onPress={() => void run(() => savePeriodDates(target, form, gql), td('saved'))}
            className="w-full"
          />
          {target.ownDates ? (
            <Button
              variant="ghost"
              label={td('reset')}
              disabled={saving}
              onPress={() => void run(() => resetPeriodDates(target, gql), td('resetDone'))}
              className="w-full"
            />
          ) : null}
        </TwView>
      }
    >
      <TwView className="gap-4">
        <DatePicker
          label={td('cut')}
          value={form.statementDate || undefined}
          onChange={(next) => change({ statementDate: next ?? '' })}
          locale={locale}
          closeLabel={t('common.close')}
        />
        <DatePicker
          label={td('due')}
          value={form.paymentDueDate || undefined}
          onChange={(next) => change({ paymentDueDate: next ?? '' })}
          locale={locale}
          closeLabel={t('common.close')}
        />
        <TwView className="gap-2">
          <Text className="px-1 text-xs text-on-surface-variant">{td('scope')}</Text>
          <Segmented
            accessibilityLabel={td('scope')}
            options={PERIOD_SCOPES.map((value) => ({ value, label: td(`scopes.${value}`) }))}
            value={form.scope}
            onValueChange={(scope) => change({ scope })}
          />
          <Text className="px-1 text-xs text-on-surface-variant">{td(`scopeHints.${form.scope}`)}</Text>
        </TwView>
        {message ? <Text className="text-[13px] text-expense">{message}</Text> : null}
      </TwView>
    </Sheet>
  );
}
