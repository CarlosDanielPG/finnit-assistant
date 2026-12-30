import * as React from 'react';
import { useTranslations } from 'use-intl';
import { Search } from 'lucide-react-native';

import { debtErrorMessage } from '@finnit/core/debts/api';
import { linkErrorMessage } from '@finnit/core/transaction-detail/link-errors';
import { lenderPaymentErrorKey } from '@finnit/core/debts/lender-payment';
import type { DayKey } from '@finnit/core/finance/dates';
import {
  buildLinkOptionsView,
  initialPaymentOf,
  linkLoanPayment,
  loadLoanLinkOptions,
  searchLoanPayments,
  type LinkOptionsView,
  type LinkTargetRow,
  type LinkTargetState,
} from '@finnit/core/debts/links';
import { TwView } from '@finnit/ui-native/lib/tw';
import { Badge, type BadgeVariant } from '@finnit/ui-native/components/ui/badge';
import { Button } from '@finnit/ui-native/components/ui/button';
import { Input } from '@finnit/ui-native/components/ui/input';
import { Select } from '@finnit/ui-native/components/ui/select';
import { Sheet, SheetBody } from '@finnit/ui-native/components/ui/sheet';
import { Text } from '@finnit/ui-native/components/ui/text';

import { useGql } from '@/lib/graphql/runner';
import { useLocalizer } from '@/lib/i18n/i18n-provider';
import { useMaskMoney } from '@/lib/privacy/use-masked';
import { ChoiceRow } from './choice-row';

const STATE_BADGE: Record<LinkTargetState, BadgeVariant> = {
  open: 'outline',
  overdue: 'expense',
  paid_without_movement: 'muted',
};

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; view: LinkOptionsView };

/** A personal loan's payment the movement can't simply pay (another amount). */
export interface LenderLinkTarget {
  debtId: string;
  occurrenceId: string;
  dueDate: DayKey;
  loanName: string;
}

/**
 * "Ligar a préstamo" from a movement (the web's LinkLoanDialog): the loan
 * and the payment the expense covers; the one due that day comes selected.
 * A personal loan's payment that owes another amount answers
 * needsReceiver: `onNeedsLender` opens "Pagar a …" with this movement.
 */
export function LinkLoanSheet({
  transactionId,
  amountLabel,
  onClose,
  onLinked,
  onNeedsLender,
}: {
  transactionId: string;
  amountLabel: string;
  onClose: () => void;
  onLinked: (loanName: string) => void;
  onNeedsLender?: (target: LenderLinkTarget) => void;
}) {
  const l = useLocalizer();
  const gql = useGql();
  const money = useMaskMoney();
  const t = useTranslations('debts.links');
  const tc = useTranslations('common');
  const [state, setState] = React.useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = React.useState(0);
  const [debtId, setDebtId] = React.useState<string | null>(null);
  const [occurrenceId, setOccurrenceId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    loadLoanLinkOptions(transactionId, gql)
      .then((options) => {
        if (!live) return;
        const view = buildLinkOptionsView(options, l);
        setState({ status: 'ready', view });
        setDebtId(view.initialDebtId);
        setOccurrenceId(view.initialOccurrenceId);
      })
      .catch((e: unknown) => live && setState({ status: 'error', message: linkErrorMessage(e, l.t, debtErrorMessage) }));
    return () => {
      live = false;
    };
  }, [transactionId, gql, l, attempt]);

  const view = state.status === 'ready' ? state.view : null;
  const loan = view?.loans.find((x) => x.debtId === debtId) ?? null;
  const payment = loan?.payments.find((p) => p.occurrenceId === occurrenceId) ?? null;

  const found = view && query.trim() ? searchLoanPayments(view, query) : null;

  const row = (p: LinkTargetRow, loanId: string, loanName?: string) => (
    <ChoiceRow
      key={p.occurrenceId}
      selected={occurrenceId === p.occurrenceId}
      title={loanName ?? p.dateLabel}
      meta={loanName ? p.dateLabel : undefined}
      amount={money(p.amountLabel)}
      badges={
        <>
          {p.suggested ? <Badge variant="brand" label={t('suggested')} /> : null}
          <Badge variant={STATE_BADGE[p.state]} label={t(`states.${p.state}`)} />
        </>
      }
      onPress={() => {
        setDebtId(loanId);
        setOccurrenceId(p.occurrenceId);
      }}
    />
  );

  async function save() {
    if (!loan || !payment) return;
    setSaving(true);
    setError(null);
    try {
      await linkLoanPayment(payment.occurrenceId, transactionId, gql);
      onLinked(loan.label);
    } catch (e) {
      if (onNeedsLender && lenderPaymentErrorKey(e) === 'debts.lenderPayment.errors.needsReceiver') {
        onNeedsLender({ debtId: loan.debtId, occurrenceId: payment.occurrenceId, dueDate: payment.dueDate, loanName: loan.label });
        return;
      }
      setError(linkErrorMessage(e, l.t, debtErrorMessage));
      setSaving(false);
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(next) => !next && !saving && onClose()}
      title={t('title')}
      description={t('description', { amount: money(amountLabel) })}
      closeLabel={tc('close')}
      footer={<Button label={saving ? t('saving') : t('submit')} onPress={save} disabled={saving || !payment} className="w-full" />}>
      <SheetBody maxHeight={520}>
        {state.status === 'loading' ? <Text className="text-sm text-on-surface-variant">{t('loading')}</Text> : null}
        {state.status === 'error' ? (
          <TwView className="flex-row items-center gap-2">
            <Text className="flex-1 text-sm">{state.message}</Text>
            <Button size="sm" variant="outline" label={t('retry')} onPress={() => {
                setState({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            />
          </TwView>
        ) : null}
        {view && view.loans.length === 0 ? <Text className="text-sm text-on-surface-variant">{t('noLoans')}</Text> : null}
        {view && view.loans.length > 0 ? (
          <Input
            icon={Search}
            placeholder={t('paymentSearch')}
            accessibilityLabel={t('paymentSearch')}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
        ) : null}
        {found ? (
          found.length === 0 ? (
            <Text className="px-1 text-sm text-on-surface-variant">{t('noPaymentResults')}</Text>
          ) : (
            <TwView accessibilityRole="radiogroup" className="gap-2">
              {found.map((x) => row(x.payment, x.loan.debtId, x.loan.label))}
            </TwView>
          )
        ) : null}
        {view && !found && view.loans.length > 0 ? (
          <>
            <Select
              label={t('loan')}
              title={t('loan')}
              options={view.loans.map((x) => ({ value: x.debtId, label: x.label }))}
              value={debtId}
              onValueChange={(next) => {
                setDebtId(next);
                const picked = view.loans.find((x) => x.debtId === next);
                setOccurrenceId(picked ? initialPaymentOf(picked) : null);
              }}
              placeholder={t('loanPlaceholder')}
              searchable={view.loans.length > 6}
              searchPlaceholder={t('loanSearch')}
              emptyLabel={t('noResults')}
              closeLabel={tc('close')}
            />
            {loan ? (
              <TwView className="gap-2">
                <Text className="px-1 text-sm text-on-surface-variant">{t('pickPayment')}</Text>
                {loan.payments.length === 0 ? (
                  <Text className="px-1 text-sm text-on-surface-variant">{t('noPayments')}</Text>
                ) : (
                  <TwView accessibilityRole="radiogroup" className="gap-2">
                    {loan.payments.map((p) => row(p, loan.debtId))}
                  </TwView>
                )}
              </TwView>
            ) : null}
            {payment?.state === 'paid_without_movement' ? <Text className="px-1 text-xs text-on-surface-variant">{t('paidWithoutHint')}</Text> : null}
          </>
        ) : null}
        {error ? <Text className="text-[13px] text-expense">{error}</Text> : null}
      </SheetBody>
    </Sheet>
  );
}
