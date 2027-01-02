/**
 * Changing the dates of a credit card's period (`Cambiar fechas`): only that
 * one, or that one and the following. Pure rules shared by the API and the
 * device, which store the same result.
 *
 * A single period keeps its own dates (`CardTerms.periods`). Changing the
 * following ones too gives the card new days from that period on, and the
 * days it had stay for the periods before (`CardTerms.past`), so closed
 * periods don't move.
 */
import {
  addDays,
  daysOfMonthPeriod,
  monthIndexOf,
  normalPeriodDates,
  periodsAround,
  statementOn,
  type CardTerms,
  type DayKey,
  type MonthKey,
  type PastTerms,
  type PeriodDates,
  type PlacedPeriod,
} from './credit-card-cycle';

export type PeriodScope = 'period' | 'following';

/** Why the dates can't be used. */
export type PeriodDatesError =
  /** The payment is due on or before the cut-off. */
  | 'dueBeforeCut'
  /** The cut-off runs into the period before (or its payment date). */
  | 'beforePrevious'
  /** The cut-off runs into the next period. */
  | 'afterNext'
  /** The payment is due after the next cut-off. */
  | 'dueAfterNext'
  /** For the following ones too: the cut-off must be in the period's month or the next. */
  | 'followingMonth';

export type PeriodDatesResult =
  | { terms: CardTerms; error?: undefined }
  | { terms?: undefined; error: PeriodDatesError };

const dayNumber = (day: DayKey) => Number(day.slice(8, 10));

/** The period a day falls in, with its place in the card's sequence. */
export function periodAt(day: DayKey, terms: CardTerms): PlacedPeriod {
  const cut = statementOn(day, terms);
  return periodsAround(cut, terms).find((p) => p.statementDate === cut)!;
}

/** The cut-off of a month's period, looked for around the one it had. */
export function cutOfMonth(
  terms: CardTerms,
  near: DayKey,
  month: MonthKey,
): DayKey {
  // The normal date may be on either side of the one it had.
  const around = [near, `${month}-01`, `${month}-28`].map((day) =>
    periodAt(day, terms),
  );
  return (around.find((p) => p.month === month) ?? around[0]!).statementDate;
}

/** Checks a period's new dates against its neighbours' in the new terms. */
function checkDates(
  dates: PeriodDates,
  current: PlacedPeriod,
  terms: CardTerms,
): PeriodDatesError | null {
  const { statementDate: cut, paymentDueDate: due } = dates;
  if (due <= cut) return 'dueBeforeCut';
  const around = periodsAround(current.statementDate, terms).filter(
    (p) => p.month !== dates.month,
  );
  const before = around.filter((p) => p.month < dates.month).at(-1);
  // Moving only the payment date never complains about the cut-off.
  const moved = cut !== current.statementDate;
  if (
    moved &&
    before &&
    (cut <= before.statementDate || cut < before.paymentDueDate)
  ) {
    return 'beforePrevious';
  }
  // The new days may close a period on this very cut-off: this one takes its place.
  const placed = periodsAround(cut, terms);
  const index = placed.findIndex((p) => p.month === dates.month);
  const next = placed[index + 1];
  if (index < 0) return 'beforePrevious';
  if (next && due > next.statementDate) return 'dueAfterNext';
  return null;
}

/**
 * The card's terms after giving the period that contains `period` new
 * dates, or why they can't be used. With `following`, the days of the new
 * dates are the card's from that period on, and the following periods lose
 * the dates of their own they had.
 */
export function changePeriodDates(
  terms: CardTerms,
  change: {
    period: DayKey;
    statementDate: DayKey;
    paymentDueDate: DayKey;
    scope: PeriodScope;
  },
): PeriodDatesResult {
  const current = periodAt(change.period, terms);
  const { month } = current;
  const dates: PeriodDates = {
    month,
    statementDate: change.statementDate,
    paymentDueDate: change.paymentDueDate,
  };
  if (dates.paymentDueDate <= dates.statementDate) {
    return { error: 'dueBeforeCut' };
  }

  if (change.scope === 'period') {
    const following = periodsAround(current.statementDate, terms).find(
      (p) => p.month > month,
    );
    if (following && dates.statementDate >= following.statementDate) {
      return { error: 'afterNext' };
    }
    const next: CardTerms = {
      ...terms,
      periods: [
        ...(terms.periods ?? []).filter((p) => p.month !== month),
        dates,
      ].sort((a, b) => a.month.localeCompare(b.month)),
    };
    const error = checkDates(dates, current, next);
    return error ? { error } : { terms: next };
  }

  const from = monthIndexOf(month);
  const cutMonth = monthIndexOf(dates.statementDate);
  if (cutMonth !== from && cutMonth !== from + 1) {
    return { error: 'followingMonth' };
  }
  const had = daysOfMonthPeriod(from, terms);
  const normal = normalPeriodDates(from, terms);
  // An unchanged date keeps its day: a 31 that fell on the 30th stays 31.
  const days = {
    statementDay:
      dates.statementDate === normal.statementDate
        ? had.statementDay
        : dayNumber(dates.statementDate),
    paymentDueDay:
      dates.paymentDueDate === normal.paymentDueDate
        ? had.paymentDueDay
        : dayNumber(dates.paymentDueDate),
  };
  const before = daysOfMonthPeriod(from - 1, terms);
  const kept = (terms.past ?? []).filter((p) => p.untilMonth <= month);
  const past: PastTerms[] = kept.some((p) => p.untilMonth === month)
    ? kept
    : [
        ...kept,
        {
          untilMonth: month,
          statementDay: before.statementDay,
          paymentDueDay: before.paymentDueDay,
        },
      ];
  const last = past.at(-1)!;
  const next: CardTerms = {
    ...days,
    // The chosen dates are this period's own, also over its statement's.
    periods: [...(terms.periods ?? []).filter((p) => p.month < month), dates],
    // The same days as before: nothing to remember.
    past:
      last.untilMonth === month &&
      last.statementDay === days.statementDay &&
      last.paymentDueDay === days.paymentDueDay
        ? past.slice(0, -1)
        : past,
  };
  const error = checkDates(dates, current, next);
  return error ? { error } : { terms: next };
}

/** The card's terms with the period back on the card's days ("Volver a las fechas normales"). */
export function resetPeriodDates(
  terms: CardTerms,
  period: DayKey,
): PeriodDatesResult {
  const current = periodAt(period, terms);
  if (!current.own) return { terms };
  const next: CardTerms = {
    ...terms,
    periods: terms.periods!.filter((p) => p.month !== current.month),
  };
  const normal = normalPeriodDates(monthIndexOf(current.month), next);
  const error = checkDates({ month: current.month, ...normal }, current, next);
  return error ? { error } : { terms: next };
}

/**
 * Where one plan's installments (oldest first) go when the card's dates
 * change: one billed on a cut-off follows it, and any other stays unless it
 * would change period. Two never end up on the same cut-off: when a period
 * disappears, the ones after go one cut-off later. Only the ones that move.
 */
export function movedInstallments<T extends { day: DayKey }>(
  installments: readonly T[],
  before: CardTerms,
  after: CardTerms,
): { item: T; day: DayKey }[] {
  const moves: { item: T; day: DayKey }[] = [];
  let last: DayKey | null = null;
  for (const item of installments) {
    const was = periodAt(item.day, before);
    const now = periodsAround(was.statementDate, after).find(
      (p) => p.month === was.month,
    );
    const inPlace =
      item.day !== was.statementDate &&
      now !== undefined &&
      statementOn(item.day, after) === now.statementDate;
    let day = inPlace
      ? item.day
      : (now?.statementDate ?? statementOn(item.day, after));
    if (last !== null && day <= last)
      day = statementOn(addDays(last, 1), after);
    if (day !== item.day) moves.push({ item, day });
    last = day;
  }
  return moves;
}

/**
 * A statement whose cut-off isn't its period's: the period it belongs to
 * and both pairs of dates, to ask which ones to use. Null when they agree,
 * when the user already set that period's dates, or without a cut-off.
 */
export function statementDatesOffer(
  statement: { statementDate: DayKey | null; paymentDueDate: DayKey | null },
  terms: CardTerms,
): {
  current: PeriodDates;
  proposed: { statementDate: DayKey; paymentDueDate: DayKey };
} | null {
  const cut = statement.statementDate;
  if (!cut) return null;
  const around = periodsAround(cut, terms);
  if (around.some((p) => p.statementDate === cut)) return null;
  const apart = (p: PlacedPeriod) =>
    Math.abs(Date.parse(p.statementDate) - Date.parse(cut)) / 86_400_000;
  const nearest = around.reduce((a, b) => (apart(b) < apart(a) ? b : a));
  const month: MonthKey = cut.slice(0, 7);
  const period =
    apart(nearest) <= NEAR_DAYS
      ? nearest
      : (around.find((p) => p.month === month) ?? nearest);
  if (period.own) return null;
  return {
    current: {
      month: period.month,
      statementDate: period.statementDate,
      paymentDueDate: period.paymentDueDate,
    },
    proposed: {
      statementDate: cut,
      paymentDueDate:
        statement.paymentDueDate && statement.paymentDueDate > cut
          ? statement.paymentDueDate
          : dueLike(cut, period),
    },
  };
}

/** A cut-off this close to a period's is that period's. */
const NEAR_DAYS = 10;

/** A due date as many days after the cut-off as the period's. */
function dueLike(cut: DayKey, period: PlacedPeriod): DayKey {
  const days =
    (Date.parse(period.paymentDueDate) - Date.parse(period.statementDate)) /
    86_400_000;
  return addDays(cut, days);
}
