import {
  dayKeyOf,
  relativeDayLabel,
  shortDate,
  type DayKey,
} from '../finance/dates';
import { maskLabelsDeep } from '../finance/mask-deep';
import { formatMoney } from '../finance/money';
import type { Localizer } from '../i18n/translator';
import type { ApiCardPeriod, CardPaymentDraft } from './card-period';

const draftOf = (period: ApiCardPeriod, amount: number): CardPaymentDraft => ({
  accountId: period.accountId,
  amount: amount > 0 ? amount.toFixed(2) : '',
  dueDate: dayKeyOf(period.paymentDueDate),
});

/** The closed cycle still to pay with the nearest due date, else the latest overdue one. */
function owedPeriod(
  periods: ReadonlyArray<ApiCardPeriod>,
): ApiCardPeriod | null {
  const owing = periods.filter(
    (p) => p.status !== 'open' && p.status !== 'paid' && p.remaining > 0,
  );
  const byDue = (a: ApiCardPeriod, b: ApiCardPeriod) =>
    dayKeyOf(a.paymentDueDate).localeCompare(dayKeyOf(b.paymentDueDate));
  const due = owing.filter((p) => p.status === 'due').sort(byDue)[0];
  const overdue = owing
    .filter((p) => p.status === 'unpaid')
    .sort((a, b) => byDue(b, a))[0];
  return due ?? overdue ?? null;
}

/**
 * What the card's "Pagar tarjeta" (at the top of its page) pays: the closed
 * cycle still to pay with the nearest due date, else the latest overdue
 * one, else the running cycle (what it has so far). Null without cycles
 * (no cut-off and payment days): a payment without a cycle.
 */
export function cardPayTarget(
  periods: ReadonlyArray<ApiCardPeriod>,
): CardPaymentDraft | null {
  const pick = owedPeriod(periods);
  if (pick) return draftOf(pick, pick.remaining);
  const open = periods.find((p) => p.status === 'open');
  return open ? draftOf(open, open.balanceAtStatement) : null;
}

/** "Por pagar" in the card's Resumen: how much and by when. */
export interface CardPaymentView {
  amount: string;
  /** "Antes del 27 nov · En 6 días", "Venció el 27 nov" or the next cut-off. */
  when: string;
  /** "Pago mínimo: $350.00", from the card's statement. */
  minimum: string | null;
  /** due: to pay; overdue: its date passed; none: nothing to pay yet. */
  state: 'due' | 'overdue' | 'none';
}

/**
 * The payment "Pagar tarjeta" makes, in words: what is left of the cycle to
 * pay (`cardPayTarget`) and its due date. With every closed cycle paid,
 * nothing yet, and what the running one has so far. Null without cycles.
 */
export function buildCardPayment(
  periods: ReadonlyArray<ApiCardPeriod>,
  today: DayKey,
  { locale, t }: Localizer,
): CardPaymentView | null {
  const pick = owedPeriod(periods);
  if (pick) {
    const money = (n: number) => formatMoney(n, pick.currency, locale);
    const due = dayKeyOf(pick.paymentDueDate);
    const overdue = pick.status === 'unpaid';
    const date = shortDate(due, locale);
    return {
      amount: money(pick.remaining),
      when: overdue
        ? t('accounts.payment.overdue', { date })
        : t('accounts.payment.before', {
            date,
            relative: relativeDayLabel(due, today, locale),
          }),
      minimum:
        pick.minimumPayment !== null && pick.minimumPayment > pick.paid
          ? t('accounts.payment.minimum', {
              amount: money(pick.minimumPayment),
            })
          : null,
      state: overdue ? 'overdue' : 'due',
    };
  }
  const open = periods.find((p) => p.status === 'open');
  if (!open) return null;
  return {
    amount: formatMoney(0, open.currency, locale),
    when: t('accounts.payment.none', {
      date: shortDate(dayKeyOf(open.statementDate), locale),
      amount: formatMoney(open.balanceAtStatement, open.currency, locale),
    }),
    minimum: null,
    state: 'none',
  };
}

/** "Ocultar montos". */
export function maskCardPayment(payment: CardPaymentView): CardPaymentView {
  return maskLabelsDeep(payment);
}
