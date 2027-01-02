/**
 * "Cambiar fechas" of a credit card's period, done on the device like the
 * API's CardPeriodDatesService, with the same rules
 * (`@finnit/rules/card-period-dates`): the card's days and changed dates,
 * and its installments following their cut-offs.
 */
import { changePeriodDates, cutOfMonth, movedInstallments, periodAt, resetPeriodDates, type PeriodDatesResult, type PeriodScope } from '@finnit/rules/card-period-dates';
import type { CardTerms, DayKey } from '@finnit/rules/credit-card-cycle';

import { isDayKey } from '../../finance/dates';
import { readCardTerms } from '../card-terms';
import { Draft, type Row } from '../draft';
import { recordChange } from '../engine';
import { opLabel } from '../labels';
import type { LocalContext, RootResolver } from '../local-graphql';
import { cardQueries } from '../resolvers/cards';
import { LocalValidationError } from './finance';

const dayOf = (value: unknown): DayKey => String(value).slice(0, 10);
const dateOf = (day: DayKey) => `${day}T00:00:00.000Z`;

function requireDay(value: unknown): DayKey {
  const day = String(value);
  if (!isDayKey(day)) throw new LocalValidationError(`${day} is not a date`);
  return day;
}

/** Writes the card's days and its changed dates, only what differs. */
function writeTerms(draft: Draft, accountId: string, before: CardTerms, after: CardTerms, now: string): void {
  draft.patch('CreditCardTerms', accountId, { statementDay: after.statementDay, paymentDueDay: after.paymentDueDay, updatedAt: now });
  const write = <T extends object>(entity: string, had: readonly T[], has: readonly T[], keyOf: (row: T) => string, data: (row: T) => Record<string, unknown>) => {
    const kept = new Set(has.map(keyOf));
    for (const row of had) if (!kept.has(keyOf(row))) draft.delete(entity, `${accountId}#${keyOf(row)}`);
    for (const row of has) {
      const same = had.some((h) => keyOf(h) === keyOf(row) && JSON.stringify(data(h)) === JSON.stringify(data(row)));
      if (!same) draft.put(entity, `${accountId}#${keyOf(row)}`, { accountId, version: 1, ...data(row) });
    }
  };
  write('CardPeriodDates', before.periods ?? [], after.periods ?? [], (p) => p.month, (p) => ({
    month: p.month,
    statementDate: dateOf(p.statementDate),
    paymentDueDate: dateOf(p.paymentDueDate),
  }));
  write('CardPastTerms', before.past ?? [], after.past ?? [], (p) => p.untilMonth, (p) => ({
    untilMonth: p.untilMonth,
    statementDay: p.statementDay,
    paymentDueDay: p.paymentDueDay,
  }));
}

/** The card's purchases in installments are billed on the new cut-offs. */
async function moveInstallments(draft: Draft, ctx: LocalContext, accountId: string, before: CardTerms, after: CardTerms): Promise<void> {
  const now = ctx.now.toISOString();
  for (const plan of await draft.list('Debt', { userId: ctx.userId, linkedAccountId: accountId, loanType: 'card_installments' })) {
    const [expense] = await draft.list('RecurringExpense', { debtId: plan.id });
    if (!expense) continue;
    const rows = (await draft.list('RecurringOccurrence', { recurringExpenseId: expense.id }))
      .map((row) => ({ row, day: dayOf(row.dueDate) }))
      .sort((a, b) => a.day.localeCompare(b.day));
    const moves = movedInstallments(rows, before, after);
    if (moves.length === 0) continue;
    // Paid before registering them: their payments follow.
    const payments = (await draft.list('DebtPayment', { debtId: plan.id })).filter((p) => !p.transactionId && !p.chargeId);
    for (const { item, day } of moves) {
      draft.patch('RecurringOccurrence', item.row.id, {
        dueDate: dateOf(day),
        updatedAt: now,
        // A missed one moved ahead is open again.
        ...(item.row.status === 'missed' && day >= ctx.today && { status: 'upcoming' }),
      });
      if (item.row.status !== 'paid' || item.row.transactionId) continue;
      const payment = payments.find((p) => dayOf(p.date) === item.day);
      if (payment) draft.patch('DebtPayment', payment.id, { date: dateOf(day) });
    }
    await refreshPlan(draft, ctx, plan, expense);
  }
}

/** The plan ends on its last installment and asks for the next open one. */
async function refreshPlan(draft: Draft, ctx: LocalContext, plan: Row, expense: Row): Promise<void> {
  const rows = (await draft.list('RecurringOccurrence', { recurringExpenseId: expense.id }))
    .filter((o) => o.status !== 'skipped')
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const last = rows.at(-1)?.dueDate;
  if (!last) return;
  const next = rows.find((o) => o.status === 'upcoming' && dayOf(o.dueDate) >= ctx.today);
  draft.patch('Debt', plan.id, { dueDate: last });
  draft.patch('RecurringExpense', expense.id, {
    endDate: last,
    nextDueDate: next?.dueDate ?? null,
    ...(next && { amount: next.expectedAmount }),
  });
}

async function apply(
  ctx: LocalContext,
  kind: 'setPeriodDates' | 'resetPeriodDates',
  input: Record<string, unknown>,
  change: (terms: CardTerms) => PeriodDatesResult,
) {
  const accountId = String(input.accountId);
  const draft = new Draft(ctx);
  const account = await draft.get('Account', accountId);
  if (!account || account.userId !== ctx.userId) throw new LocalValidationError('Account not found');
  const card = await readCardTerms(draft, accountId);
  if (account.type !== 'credit' || !card) throw new LocalValidationError('The card has no cut-off and payment days');
  const { terms, error } = change(card.terms);
  if (error) {
    throw Object.assign(new LocalValidationError("The period's dates are not valid"), { reason: `cardPeriodDates.${error}` });
  }
  writeTerms(draft, accountId, card.terms, terms, ctx.now.toISOString());
  await moveInstallments(draft, ctx, accountId, card.terms, terms);
  await recordChange(ctx.store, { now: () => ctx.now, uuid: ctx.uuid }, {
    entity: 'CreditCardTerms',
    kind,
    entityId: accountId,
    args: { input },
    base: await ctx.store.getBase('CreditCardTerms', accountId),
    effects: draft.effects,
    label: opLabel(kind === 'setPeriodDates' ? 'cardPeriodDates' : 'cardPeriodDatesReset', { name: String(account.name) }),
    dependsOn: [accountId],
  });
  return terms;
}

const showPeriod = (ctx: LocalContext, accountId: string, statementDate: DayKey) =>
  cardQueries.creditCardPeriod!({ accountId, statementDate }, ctx);

export const cardDateCommands: Record<string, RootResolver> = {
  async setCardPeriodDates(args, ctx) {
    const input = args.input as Record<string, unknown>;
    const change = {
      period: requireDay(input.period),
      statementDate: requireDay(input.statementDate),
      paymentDueDate: requireDay(input.paymentDueDate),
      scope: input.scope as PeriodScope,
    };
    await apply(ctx, 'setPeriodDates', input, (terms) => changePeriodDates(terms, change));
    return showPeriod(ctx, String(input.accountId), change.statementDate);
  },

  async resetCardPeriodDates(args, ctx) {
    const input = args.input as Record<string, unknown>;
    const period = requireDay(input.period);
    let month = '';
    const terms = await apply(ctx, 'resetPeriodDates', input, (before) => {
      month = periodAt(period, before).month;
      return resetPeriodDates(before, period);
    });
    return showPeriod(ctx, String(input.accountId), cutOfMonth(terms, period, month));
  },
};
