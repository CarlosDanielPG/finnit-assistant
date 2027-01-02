'use client';

import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@finnit/ui/components/ui/button';
import { DatePicker } from '@finnit/ui/components/ui/date-picker';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@finnit/ui/components/ui/dialog';
import { RadioOption } from '@finnit/ui/components/ui/radio-option';
import { toast } from '@finnit/ui/components/ui/toaster';
import { useDialogExit } from '@finnit/ui/lib/use-dialog-exit';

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
import { gql } from '@/lib/graphql/client';
import { useLocalizer } from '@/lib/i18n/client';

/**
 * "Cambiar fechas" of a credit card's period: its cut-off and payment date,
 * only for it or also for the following ones, and "Volver a las fechas
 * normales" when it has its own. `initial` fills it in with other dates (a
 * statement's). Mounted while open.
 */
export function PeriodDatesDialog({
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
  const exit = useDialogExit();
  const { t } = useLocalizer();
  const td = useTranslations('cards.period.dates');
  const locale = useLocale();
  const scopeId = React.useId();
  const [form, setForm] = React.useState<PeriodDatesForm>(
    initial ?? {
      statementDate: target.statementDate,
      paymentDueDate: target.paymentDueDate,
      scope: 'period',
    },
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
      toast.success(done);
      exit.after(() => onSaved(cut))();
    } catch (cause) {
      setError(periodDatesErrorMessage(cause, t));
      setSaving(false);
    }
  }

  const message =
    error ?? (problem ? periodDatesProblemText(problem, t) : null);

  return (
    <Dialog
      open={exit.open}
      onOpenChange={(open) => !open && !saving && exit.close(onClose)}
    >
      <DialogContent
        onExitComplete={exit.onExitComplete}
        closeLabel={t('common.close')}
        className="sm:max-w-md"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (problem || samePeriodDates(form, target)) return;
            void run(() => savePeriodDates(target, form, gql), td('saved'));
          }}
          noValidate
          className="flex flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle>{td('title')}</DialogTitle>
            <DialogDescription>{td('description')}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <DatePicker
              label={td('cut')}
              value={form.statementDate || undefined}
              onChange={(next) => change({ statementDate: next ?? '' })}
              locale={locale}
            />
            <DatePicker
              label={td('due')}
              value={form.paymentDueDate || undefined}
              onChange={(next) => change({ paymentDueDate: next ?? '' })}
              locale={locale}
            />
            <div className="flex flex-col gap-2">
              <p id={scopeId} className="px-1 text-sm font-medium">
                {td('scope')}
              </p>
              <div
                role="radiogroup"
                aria-labelledby={scopeId}
                className="flex flex-col gap-2"
              >
                {PERIOD_SCOPES.map((scope) => (
                  <RadioOption
                    key={scope}
                    selected={form.scope === scope}
                    title={td(`scopes.${scope}`)}
                    meta={td(`scopeHints.${scope}`)}
                    onSelect={() => change({ scope })}
                  />
                ))}
              </div>
            </div>
            {message ? (
              <p role="alert" className="text-[13px] text-expense">
                {message}
              </p>
            ) : null}
            {target.ownDates ? (
              <Button
                type="button"
                variant="ghost"
                className="self-start"
                disabled={saving}
                onClick={() =>
                  void run(() => resetPeriodDates(target, gql), td('resetDone'))
                }
              >
                {td('reset')}
              </Button>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                {t('common.cancel')}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant="secondary"
              disabled={
                saving || problem !== null || samePeriodDates(form, target)
              }
            >
              {saving ? td('saving') : td('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
