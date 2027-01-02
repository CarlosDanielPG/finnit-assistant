import type { CardTerms } from '@finnit/rules/credit-card-cycle';

import type { Reader, Row } from './draft';

const dayOf = (value: unknown) => String(value).slice(0, 10);

/** A card's days with the dates the user changed, from the device's rows. */
export function cardTermsFrom(terms: Row, periods: readonly Row[], past: readonly Row[]): CardTerms {
  return {
    statementDay: Number(terms.statementDay),
    paymentDueDay: Number(terms.paymentDueDay),
    periods: periods
      .map((p) => ({ month: String(p.month), statementDate: dayOf(p.statementDate), paymentDueDate: dayOf(p.paymentDueDate) }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    past: past
      .map((p) => ({ untilMonth: String(p.untilMonth), statementDay: Number(p.statementDay), paymentDueDay: Number(p.paymentDueDay) }))
      .sort((a, b) => a.untilMonth.localeCompare(b.untilMonth)),
  };
}

/** The same for one card; null while it has no cut-off and payment days. */
export async function readCardTerms(reader: Reader, accountId: string): Promise<{ row: Row; terms: CardTerms } | null> {
  const [row] = await reader.list('CreditCardTerms', { accountId });
  if (!row) return null;
  const [periods, past] = await Promise.all([reader.list('CardPeriodDates', { accountId }), reader.list('CardPastTerms', { accountId })]);
  return { row, terms: cardTermsFrom(row, periods, past) };
}
