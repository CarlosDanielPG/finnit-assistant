import type { Prisma } from '@finnit/database';

import { dayKey, type CardTerms } from './credit-card-cycle';

/** What a card's periods are worked out from: its days and the dates the user changed. */
export const CARD_TERMS_SELECT = {
  statementDay: true,
  paymentDueDay: true,
  periods: {
    select: { month: true, statementDate: true, paymentDueDate: true },
    orderBy: { month: 'asc' },
  },
  past: {
    select: { untilMonth: true, statementDay: true, paymentDueDay: true },
    orderBy: { untilMonth: 'asc' },
  },
} satisfies Prisma.CreditCardTermsSelect;

/** The stored terms as the cycle rules take them (null without terms). */
export function cardTermsOf(
  row:
    | {
        statementDay: number;
        paymentDueDay: number;
        periods?: {
          month: string;
          statementDate: Date;
          paymentDueDate: Date;
        }[];
        past?: {
          untilMonth: string;
          statementDay: number;
          paymentDueDay: number;
        }[];
      }
    | null
    | undefined,
): CardTerms | null {
  if (!row) return null;
  return {
    statementDay: row.statementDay,
    paymentDueDay: row.paymentDueDay,
    periods: (row.periods ?? []).map((p) => ({
      month: p.month,
      statementDate: dayKey(p.statementDate),
      paymentDueDate: dayKey(p.paymentDueDate),
    })),
    past: (row.past ?? []).map((p) => ({
      untilMonth: p.untilMonth,
      statementDay: p.statementDay,
      paymentDueDay: p.paymentDueDay,
    })),
  };
}
