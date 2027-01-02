import { Injectable } from '@nestjs/common';
import { AccountType, LoanType, Prisma } from '@finnit/database';
import {
  changePeriodDates,
  cutOfMonth,
  movedInstallments,
  periodAt,
  resetPeriodDates,
  type PeriodDatesResult,
} from '@finnit/rules/card-period-dates';

import {
  CardPeriodDatesError,
  InvalidAccountTypeError,
  NotFoundError,
  ValidationError,
} from '../../common/exceptions/graphql-error.exception';
import { localToday } from '../../common/utils/local-date.util';
import { PrismaService } from '../../services/prisma.service';
import { refreshCardPlan } from '../debts/card-schedule';
import { CARD_TERMS_SELECT, cardTermsOf } from './card-terms';
import { dayKey, type CardTerms, type DayKey } from './credit-card-cycle';
import { CreditCardsService } from './credit-cards.service';
import type {
  CreditCardPeriod,
  ResetCardPeriodDatesInput,
  SetCardPeriodDatesInput,
} from './dto/credit-card.dto';

type Client = Prisma.TransactionClient;

const dateOf = (day: DayKey) => new Date(`${day}T00:00:00.000Z`);

/** Whether the day exists ("2027-02-30" matches the format but doesn't). */
const isRealDay = (day: DayKey) => {
  const date = dateOf(day);
  return !Number.isNaN(date.getTime()) && dayKey(date) === day;
};

/**
 * "Cambiar fechas" of a credit card's period: its own cut-off and payment
 * date, or new days for it and the following ones. The rules are
 * `@finnit/rules/card-period-dates` (the device runs them too); here they
 * are stored, and the card's installments follow their cut-offs.
 */
@Injectable()
export class CardPeriodDatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cards: CreditCardsService,
  ) {}

  async set(
    userId: string,
    input: SetCardPeriodDatesInput,
  ): Promise<CreditCardPeriod> {
    for (const day of [
      input.period,
      input.statementDate,
      input.paymentDueDate,
    ]) {
      if (!isRealDay(day)) throw new ValidationError(`${day} is not a date`);
    }
    await this.apply(userId, input.accountId, (terms) =>
      changePeriodDates(terms, input),
    );
    return this.period(userId, input.accountId, input.statementDate);
  }

  /** "Volver a las fechas normales": the period follows the card's days again. */
  async reset(
    userId: string,
    input: ResetCardPeriodDatesInput,
  ): Promise<CreditCardPeriod> {
    if (!isRealDay(input.period)) {
      throw new ValidationError(`${input.period} is not a date`);
    }
    let cut = input.period;
    await this.apply(userId, input.accountId, (terms) => {
      const { month } = periodAt(input.period, terms);
      const result = resetPeriodDates(terms, input.period);
      if (result.terms) cut = cutOfMonth(result.terms, input.period, month);
      return result;
    });
    return this.period(userId, input.accountId, cut);
  }

  private async period(userId: string, accountId: string, cut: DayKey) {
    const period = await this.cards.period(userId, accountId, cut);
    if (!period) throw new NotFoundError('Period not found');
    return period;
  }

  private async apply(
    userId: string,
    accountId: string,
    change: (terms: CardTerms) => PeriodDatesResult,
  ): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const account = await tx.account.findFirst({
        where: { id: accountId, userId },
        select: { type: true },
      });
      if (!account) throw new NotFoundError('Account not found');
      if (account.type !== AccountType.credit) {
        throw new InvalidAccountTypeError(
          'Only credit cards have billing periods',
        );
      }
      // One change of a card's dates at a time.
      await tx.$queryRaw`SELECT 1 FROM "CreditCardTerms" WHERE "accountId" = ${accountId} FOR UPDATE`;
      const before = cardTermsOf(
        await tx.creditCardTerms.findUnique({
          where: { accountId },
          select: CARD_TERMS_SELECT,
        }),
      );
      if (!before) {
        throw new ValidationError('The card has no cut-off and payment days');
      }
      const { terms: after, error } = change(before);
      if (error) throw new CardPeriodDatesError(error);
      await saveTerms(tx, accountId, after);
      await moveInstallments(tx, accountId, before, after);
    });
  }
}

/** Writes the card's days and its changed dates (rows that didn't change stay). */
async function saveTerms(
  tx: Client,
  accountId: string,
  terms: CardTerms,
): Promise<void> {
  const periods = terms.periods ?? [];
  const past = terms.past ?? [];
  // Its version must say the card's dates changed, also when only a period's
  // did: the sync trigger ignores updatedAt alone.
  await tx.creditCardTerms.update({
    where: { accountId },
    data: {
      statementDay: terms.statementDay,
      paymentDueDay: terms.paymentDueDay,
      clientUpdatedAt: new Date(),
    },
  });
  await tx.cardPeriodDates.deleteMany({
    where: { accountId, month: { notIn: periods.map((p) => p.month) } },
  });
  await tx.cardPastTerms.deleteMany({
    where: { accountId, untilMonth: { notIn: past.map((p) => p.untilMonth) } },
  });
  for (const { month, ...dates } of periods) {
    const data = {
      statementDate: dateOf(dates.statementDate),
      paymentDueDate: dateOf(dates.paymentDueDate),
    };
    await tx.cardPeriodDates.upsert({
      where: { accountId_month: { accountId, month } },
      create: { id: `${accountId}#${month}`, accountId, month, ...data },
      update: data,
    });
  }
  for (const { untilMonth, statementDay, paymentDueDay } of past) {
    await tx.cardPastTerms.upsert({
      where: { accountId_untilMonth: { accountId, untilMonth } },
      create: {
        id: `${accountId}#${untilMonth}`,
        accountId,
        untilMonth,
        statementDay,
        paymentDueDay,
      },
      update: { statementDay, paymentDueDay },
    });
  }
}

/** The card's purchases in installments are billed on the new cut-offs. */
async function moveInstallments(
  tx: Client,
  accountId: string,
  before: CardTerms,
  after: CardTerms,
): Promise<void> {
  const plans = await tx.debt.findMany({
    where: {
      linkedAccountId: accountId,
      loanType: LoanType.card_installments,
    },
    select: {
      id: true,
      recurringExpense: {
        select: { occurrences: { orderBy: { dueDate: 'asc' } } },
      },
    },
  });
  const today = localToday();
  for (const plan of plans) {
    const rows = (plan.recurringExpense?.occurrences ?? []).map((o) => ({
      ...o,
      day: dayKey(o.dueDate),
    }));
    const moves = movedInstallments(rows, before, after);
    if (moves.length === 0) continue;
    // Out of the way first: two installments can't share a day.
    for (const [i, { item }] of moves.entries()) {
      await tx.recurringOccurrence.update({
        where: { id: item.id },
        data: { dueDate: new Date(Date.UTC(1900, 0, 1 + i)) },
      });
    }
    // Paid before registering them: their payments follow. Read before any moves.
    const payments = await tx.debtPayment.findMany({
      where: { debtId: plan.id, transactionId: null, chargeId: null },
      select: { id: true, date: true },
    });
    for (const { item, day } of moves) {
      const dueDate = dateOf(day);
      await tx.recurringOccurrence.update({
        where: { id: item.id },
        data: {
          dueDate,
          // A missed one moved ahead is open again.
          ...(item.status === 'missed' &&
            dueDate >= today && { status: 'upcoming' }),
        },
      });
      if (item.status !== 'paid' || item.transactionId) continue;
      const payment = payments.find((p) => dayKey(p.date) === item.day);
      if (payment) {
        await tx.debtPayment.update({
          where: { id: payment.id },
          data: { date: dueDate },
        });
      }
    }
    await refreshCardPlan(tx, plan.id);
  }
}
