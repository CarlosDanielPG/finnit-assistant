/**
 * A credit card's billing cycles (periodos de corte a corte), as pure rules.
 *
 * A cycle runs from the day after the previous cut-off to its cut-off
 * (`statementDay`, clamped to the month's length). Its payment is due on the
 * next `paymentDueDay` after the cut-off. What was owed at the cut-off is
 * today's balance minus every movement after it, so payments made before the
 * cut-off (advance payments) are already in it. What counts towards a cycle
 * are the credits (payments, refunds) between its cut-off and its due date.
 *
 * Days are `YYYY-MM-DD` strings (the account's local days).
 */

export type DayKey = string;

/** The `YYYY-MM-DD` of a date-only value (midnight UTC). */
export const dayKey = (date: Date): DayKey => date.toISOString().slice(0, 10);

/** A calendar month, `YYYY-MM`. */
export type MonthKey = string;

/**
 * A period with dates of its own. `month` is the period's place in the
 * card's sequence (the month its cut-off normally falls in); the dates may
 * fall in the month before or after.
 */
export interface PeriodDates {
  month: MonthKey;
  statementDate: DayKey;
  paymentDueDate: DayKey;
}

/** The days the card had for the periods before `untilMonth`. */
export interface PastTerms {
  untilMonth: MonthKey;
  statementDay: number;
  paymentDueDay: number;
}

export interface CardTerms {
  statementDay: number;
  paymentDueDay: number;
  /** Periods whose dates the user changed. */
  periods?: readonly PeriodDates[];
  /** Earlier days of the card, when they changed from some period on. */
  past?: readonly PastTerms[];
}

export interface CycleDates {
  /** First day of the cycle (the day after the previous cut-off). */
  periodStart: DayKey;
  /** Cut-off: last day of the cycle. */
  statementDate: DayKey;
  /** Last day to pay what was owed at the cut-off without interest. */
  paymentDueDate: DayKey;
  /** The user set this period's dates: they win over the statement's. */
  ownDates?: boolean;
}

export type CycleStatus = 'open' | 'due' | 'paid' | 'unpaid';

/** A movement of the card, as the figures need it. */
export interface CycleMovement {
  day: DayKey;
  /** Signed effect on the card's balance (a charge is negative). */
  effect: number;
  /**
   * Credits that are not payments: the bank difference adjustment and the
   * bank's reversal of a purchase moved to installments (linked to its
   * plan). They still move the balance.
   */
  notPayment?: boolean;
}

/** Statement data that replaces what is computed for that cut-off. */
export interface StatementFigures {
  statementDate: DayKey;
  paymentDueDate: DayKey | null;
  periodStart: DayKey | null;
  statementBalance: number | null;
  noInterestPayment: number | null;
  minimumPayment: number | null;
}

export interface CycleFigures extends CycleDates {
  /** Owed at the cut-off (0 when the card was in favor). */
  balanceAtStatement: number;
  /** Card installment plans (MSI) of the cycle not recorded on the card yet. */
  pendingInstallments: number;
  /**
   * Installments after the cut-off of purchases already in the balance:
   * owed, but not due this cycle.
   */
  deferredInstallments: number;
  /** Installments billed in this cycle (all plans). */
  installmentsInCycle: number;
  /** Installments still to bill after the cut-off (all plans). */
  installmentBalance: number;
  /** The part of the no-interest payment that is not installments. */
  cashBalance: number;
  /** "Pago para no generar intereses". */
  noInterestPayment: number;
  minimumPayment: number | null;
  /** Credits between the cut-off and the due date. */
  paid: number;
  /** What is left of the no-interest payment. */
  remaining: number;
  status: CycleStatus;
  /** The amounts come from an imported statement. */
  fromStatement: boolean;
}

const cents = (n: number) => Math.round(n * 100) / 100;

const pad = (n: number) => String(n).padStart(2, '0');

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `day` of a month, clamped to its length (31 → 30, 28 or 29). */
export function dayOfMonth(year: number, month: number, day: number): DayKey {
  // Months may come out of range (13, 0): normalize first.
  const date = new Date(Date.UTC(year, month - 1, 1));
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

export function addDays(day: DayKey, days: number): DayKey {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`. */
export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

const parts = (day: DayKey) => {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return { year: y, month: m };
};

const monthIndex = (day: DayKey | MonthKey) => {
  const { year, month } = parts(day);
  return year * 12 + month - 1;
};

const dayInMonthAt = (index: number, day: number): DayKey =>
  dayOfMonth(Math.floor(index / 12), (index % 12) + 1, day);

export const monthKeyAt = (index: number): MonthKey =>
  `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;

export const monthIndexOf = monthIndex;

/** The card's days in force for the period of that month. */
export function daysOfMonthPeriod(
  month: number,
  terms: CardTerms,
): { statementDay: number; paymentDueDay: number } {
  const past = [...(terms.past ?? [])].sort((a, b) =>
    a.untilMonth.localeCompare(b.untilMonth),
  );
  return past.find((p) => month < monthIndex(p.untilMonth)) ?? terms;
}

/** The first `dueDay` after the cut-off. */
function firstDueAfter(cut: DayKey, dueDay: number): DayKey {
  const { year, month } = parts(cut);
  const same = dayOfMonth(year, month, dueDay);
  return same > cut ? same : dayOfMonth(year, month + 1, dueDay);
}

/** The dates of a month's period from the card's days alone. */
export function normalPeriodDates(
  month: number,
  terms: CardTerms,
): Omit<PeriodDates, 'month'> {
  const days = daysOfMonthPeriod(month, terms);
  const statementDate = dayInMonthAt(month, days.statementDay);
  return {
    statementDate,
    paymentDueDate: firstDueAfter(statementDate, days.paymentDueDay),
  };
}

export interface PlacedPeriod extends PeriodDates {
  own: boolean;
}

/** Months on each side a period's own dates can reach. */
const REACH = 3;

/**
 * The card's periods around a day, oldest first, cut-offs always rising: a
 * period that would close on or before the one before it is left out (a
 * cut-off moved to January 5 takes the place of January's own).
 */
export function periodsAround(day: DayKey, terms: CardTerms): PlacedPeriod[] {
  const center = monthIndex(day);
  const own = new Map((terms.periods ?? []).map((p) => [p.month, p]));
  const out: PlacedPeriod[] = [];
  for (let m = center - REACH; m <= center + REACH; m++) {
    const month = monthKeyAt(m);
    const set = own.get(month);
    const placed = set
      ? { ...set, own: true }
      : { month, ...normalPeriodDates(m, terms), own: false };
    const last = out[out.length - 1];
    if (!last || placed.statementDate > last.statementDate) out.push(placed);
  }
  return out;
}

/** Whether every period comes from the same two days. */
const regular = (terms: CardTerms) =>
  !terms.periods?.length && !terms.past?.length;

/** The cut-off of the cycle that contains `day`. */
export function statementOn(day: DayKey, terms: CardTerms): DayKey {
  if (!regular(terms)) {
    return periodsAround(day, terms).find((p) => p.statementDate >= day)!
      .statementDate;
  }
  const { year, month } = parts(day);
  const cut = dayOfMonth(year, month, terms.statementDay);
  return day <= cut ? cut : dayOfMonth(year, month + 1, terms.statementDay);
}

/** The cut-off before `statementDate`. */
export function previousStatement(
  statementDate: DayKey,
  terms: CardTerms,
): DayKey {
  if (!regular(terms)) {
    return periodsAround(statementDate, terms)
      .filter((p) => p.statementDate < statementDate)
      .at(-1)!.statementDate;
  }
  const { year, month } = parts(statementDate);
  return dayOfMonth(year, month - 1, terms.statementDay);
}

/** When the cut-off's payment is due: the first `paymentDueDay` after it, or the period's own date. */
export function dueDateAfter(statementDate: DayKey, terms: CardTerms): DayKey {
  if (!regular(terms)) {
    const placed = periodsAround(statementDate, terms).find(
      (p) => p.statementDate === statementDate,
    );
    if (placed) return placed.paymentDueDate;
  }
  return firstDueAfter(
    statementDate,
    daysOfMonthPeriod(monthIndex(statementDate), terms).paymentDueDay,
  );
}

/** The next payment due date on or after `day`. */
export function nextDueOn(day: DayKey, terms: CardTerms): DayKey {
  return periodsAround(day, terms)
    .map((p) => p.paymentDueDate)
    .filter((due) => due >= day)
    .sort()[0]!;
}

/**
 * The cut-off an installment set on `day` is billed on: a cut-off stays;
 * the payment due date of a cut-off goes back to that cut-off (people
 * think of the day they pay); any other day goes to its cycle's cut-off.
 */
export function cutoffFor(day: DayKey, terms: CardTerms): DayKey {
  const cut = statementOn(day, terms);
  if (cut === day) return day;
  const previous = previousStatement(cut, terms);
  return dueDateAfter(previous, terms) === day ? previous : cut;
}

export function cycleOf(statementDate: DayKey, terms: CardTerms): CycleDates {
  const ownDates = terms.periods?.some(
    (p) => p.statementDate === statementDate,
  );
  return {
    periodStart: addDays(previousStatement(statementDate, terms), 1),
    statementDate,
    paymentDueDate: dueDateAfter(statementDate, terms),
    ...(ownDates && { ownDates }),
  };
}

/**
 * The cycles to show, newest first: the open one (today's), then the closed
 * ones before it. `before` starts the list at the cycle before that cut-off.
 */
export function cyclesBefore(
  today: DayKey,
  terms: CardTerms,
  count: number,
  before?: DayKey,
): CycleDates[] {
  let cut = before
    ? previousStatement(statementOn(before, terms), terms)
    : statementOn(today, terms);
  const cycles: CycleDates[] = [];
  for (let i = 0; i < count; i++) {
    cycles.push(cycleOf(cut, terms));
    cut = previousStatement(cut, terms);
  }
  return cycles;
}

/**
 * The closed cycle whose payment is due next (or was due last, while today
 * is still before the next cut-off): the one the user is paying now.
 */
export function payingCycle(today: DayKey, terms: CardTerms): CycleDates {
  return cycleOf(previousStatement(statementOn(today, terms), terms), terms);
}

/** Balance of the card at the end of `day`: today's minus what came after. */
export function balanceAt(
  day: DayKey,
  currentBalance: number,
  movements: ReadonlyArray<CycleMovement>,
): number {
  const after = movements
    .filter((m) => m.day > day)
    .reduce((sum, m) => sum + m.effect, 0);
  return cents(currentBalance - after);
}

/** Credits (payments, refunds) in `(from, to]`. */
export function creditsIn(
  from: DayKey,
  to: DayKey,
  movements: ReadonlyArray<CycleMovement>,
): number {
  return cents(
    movements
      .filter(
        (m) => m.day > from && m.day <= to && m.effect > 0 && !m.notPayment,
      )
      .reduce((sum, m) => sum + m.effect, 0),
  );
}

/** A cycle's numbers on `today`. */
export function cycleFigures(
  dates: CycleDates,
  {
    today,
    currentBalance,
    movements,
    pendingInstallments = 0,
    deferredInstallments = 0,
    installmentsInCycle = 0,
    installmentBalance = 0,
    statement,
  }: {
    today: DayKey;
    currentBalance: number;
    movements: ReadonlyArray<CycleMovement>;
    pendingInstallments?: number;
    deferredInstallments?: number;
    installmentsInCycle?: number;
    installmentBalance?: number;
    statement?: StatementFigures | null;
  },
): CycleFigures {
  const fromStatement = Boolean(statement);
  const cycle: CycleDates = dates.ownDates
    ? dates
    : {
        periodStart: statement?.periodStart ?? dates.periodStart,
        statementDate: dates.statementDate,
        paymentDueDate: statement?.paymentDueDate ?? dates.paymentDueDate,
      };
  const computedOwed = Math.max(
    0,
    -balanceAt(cycle.statementDate, currentBalance, movements),
  );
  const balanceAtStatement = cents(statement?.statementBalance ?? computedOwed);
  // The balance has whole purchases in installments: only this cycle's
  // installment is due; plans billed month by month add theirs when the
  // card has no movement for it yet.
  const noInterestPayment = cents(
    statement?.noInterestPayment ??
      Math.max(0, computedOwed + pendingInstallments - deferredInstallments),
  );
  const paid = creditsIn(cycle.statementDate, cycle.paymentDueDate, movements);
  const remaining = cents(Math.max(0, noInterestPayment - paid));

  const status: CycleStatus =
    today <= cycle.statementDate
      ? 'open'
      : remaining <= 0
        ? 'paid'
        : today > cycle.paymentDueDate
          ? 'unpaid'
          : 'due';

  return {
    ...cycle,
    balanceAtStatement,
    pendingInstallments: cents(pendingInstallments),
    deferredInstallments: cents(deferredInstallments),
    installmentsInCycle: cents(installmentsInCycle),
    installmentBalance: cents(installmentBalance),
    cashBalance: cents(Math.max(0, noInterestPayment - installmentsInCycle)),
    noInterestPayment,
    minimumPayment: statement?.minimumPayment ?? null,
    paid,
    remaining,
    status,
    fromStatement,
  };
}

/** VAT on interest in Mexico. */
export const INTEREST_VAT = 0.16;

/**
 * An estimate of the interest for what was left unpaid at the due date,
 * charged until the next cut-off: unpaid × (annual rate / 360) × days, plus
 * VAT. The statement's real figure (average daily balance) may differ, so
 * it is only a starting point the user corrects.
 */
export function interestEstimate(
  unpaid: number,
  annualRatePercent: number | null,
  from: DayKey,
  to: DayKey,
): number | null {
  if (!annualRatePercent || annualRatePercent <= 0 || unpaid <= 0) return null;
  const days = Math.max(0, daysBetween(from, to));
  return cents(
    unpaid * (annualRatePercent / 100 / 360) * days * (1 + INTEREST_VAT),
  );
}

/** The reminders a cycle has on `today`. */
export type ReminderKind = 'statement' | 'due_soon' | 'due_today' | 'unpaid';

export const DUE_SOON_DAYS = 3;

export function remindersOn(
  today: DayKey,
  figures: CycleFigures,
): ReminderKind[] {
  const kinds: ReminderKind[] = [];
  // The day after the cut-off: the cycle just closed (its movements are in).
  if (
    today === addDays(figures.statementDate, 1) &&
    figures.noInterestPayment > 0
  ) {
    kinds.push('statement');
  }
  if (figures.remaining > 0) {
    const days = daysBetween(today, figures.paymentDueDate);
    if (days === DUE_SOON_DAYS) kinds.push('due_soon');
    if (days === 0) kinds.push('due_today');
    if (days === -1) kinds.push('unpaid');
  }
  return kinds;
}
