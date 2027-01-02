import {
  changePeriodDates,
  statementDatesOffer,
  type PeriodDatesError,
  type PeriodScope,
} from '@finnit/rules/card-period-dates';
import type { CardTerms } from '@finnit/rules/credit-card-cycle';

import { dayKeyOf, isDayKey, shortDate, type DayKey } from '../finance/dates';
import { requestErrorMessage, type GqlRunner } from '../graphql/request';
import type { Localizer, Translate } from '../i18n/translator';
import {
  CARD_PERIOD_FIELDS,
  type ApiCardPeriod,
  type CardPeriodView,
} from './card-period';

/**
 * "Cambiar fechas" of a credit card's period: its cut-off and payment date,
 * only for it or also for the following ones, and back to the card's days.
 * The rules are `@finnit/rules/card-period-dates` (the API runs the same).
 */
export type { PeriodScope };

export const SET_CARD_PERIOD_DATES_MUTATION = `mutation SetCardPeriodDates($input: SetCardPeriodDatesInput!) { setCardPeriodDates(input: $input) { ${CARD_PERIOD_FIELDS} } }`;
export const RESET_CARD_PERIOD_DATES_MUTATION = `mutation ResetCardPeriodDates($input: ResetCardPeriodDatesInput!) { resetCardPeriodDates(input: $input) { ${CARD_PERIOD_FIELDS} } }`;

export const PERIOD_SCOPES: readonly PeriodScope[] = ['period', 'following'];

/** The period being changed: its card, its days and its dates now. */
export interface PeriodDatesTarget {
  accountId: string;
  /** The card's days with the dates already changed (`ApiAccount.creditCardTerms`). */
  terms: CardTerms;
  statementDate: DayKey;
  paymentDueDate: DayKey;
  /** It has dates of its own: "Volver a las fechas normales" shows. */
  ownDates: boolean;
}

export interface PeriodDatesForm {
  statementDate: DayKey | '';
  paymentDueDate: DayKey | '';
  scope: PeriodScope;
}

/** What "Cambiar fechas" opens with; null without the card's days. */
export function periodDatesTarget(
  period: Pick<CardPeriodView, 'statementDay' | 'dueDay' | 'ownDates'>,
  accountId: string,
  terms: CardTerms | null | undefined,
): PeriodDatesTarget | null {
  return terms
    ? {
        accountId,
        terms,
        statementDate: period.statementDay,
        paymentDueDate: period.dueDay,
        ownDates: period.ownDates,
      }
    : null;
}

export type PeriodDatesProblem = PeriodDatesError | 'required';

/** Why the form can't be saved, with the API's own rules; null when it can. */
export function periodDatesProblem(
  form: PeriodDatesForm,
  target: PeriodDatesTarget,
): PeriodDatesProblem | null {
  const { statementDate, paymentDueDate, scope } = form;
  if (!isDayKey(statementDate) || !isDayKey(paymentDueDate)) return 'required';
  return (
    changePeriodDates(target.terms, {
      period: target.statementDate,
      statementDate,
      paymentDueDate,
      scope,
    }).error ?? null
  );
}

/** Nothing to save: the same dates, only for this period. */
export const samePeriodDates = (
  form: PeriodDatesForm,
  target: PeriodDatesTarget,
) =>
  form.scope === 'period' &&
  form.statementDate === target.statementDate &&
  form.paymentDueDate === target.paymentDueDate;

export const periodDatesProblemText = (
  problem: PeriodDatesProblem,
  t: Translate,
) => t(`cards.period.dates.errors.${problem}`);

const REASON = /^cardPeriodDates\.(\w+)$/;
const PROBLEMS: readonly string[] = [
  'dueBeforeCut',
  'beforePrevious',
  'afterNext',
  'dueAfterNext',
  'followingMonth',
] satisfies PeriodDatesProblem[];

/** A failed save, in the user's words (`extensions.reason` `cardPeriodDates.…`). */
export function periodDatesErrorMessage(error: unknown, t: Translate): string {
  const reason = REASON.exec(
    (error as { reason?: string } | null)?.reason ?? '',
  )?.[1];
  return reason && PROBLEMS.includes(reason)
    ? periodDatesProblemText(reason as PeriodDatesProblem, t)
    : requestErrorMessage(error, t);
}

/** Saves the dates; the period's cut-off now (its page is keyed by it). */
export async function savePeriodDates(
  target: Pick<PeriodDatesTarget, 'accountId' | 'statementDate'>,
  form: PeriodDatesForm,
  run: GqlRunner,
): Promise<DayKey> {
  const { setCardPeriodDates } = await run<{
    setCardPeriodDates: ApiCardPeriod;
  }>(SET_CARD_PERIOD_DATES_MUTATION, {
    input: {
      accountId: target.accountId,
      period: target.statementDate,
      statementDate: form.statementDate,
      paymentDueDate: form.paymentDueDate,
      scope: form.scope,
    },
  });
  return dayKeyOf(setCardPeriodDates.statementDate);
}

/** "Volver a las fechas normales"; the period's cut-off now. */
export async function resetPeriodDates(
  target: Pick<PeriodDatesTarget, 'accountId' | 'statementDate'>,
  run: GqlRunner,
): Promise<DayKey> {
  const { resetCardPeriodDates } = await run<{
    resetCardPeriodDates: ApiCardPeriod;
  }>(RESET_CARD_PERIOD_DATES_MUTATION, {
    input: { accountId: target.accountId, period: target.statementDate },
  });
  return dayKeyOf(resetCardPeriodDates.statementDate);
}

/** A statement whose cut-off isn't its period's: which dates to use. */
export interface StatementDatesOffer {
  target: PeriodDatesTarget;
  /** "Cambiar fechas" filled in with the statement's dates. */
  proposed: PeriodDatesForm;
  /** "Tu estado de cuenta corta el 15 dic y se paga el 5 ene…" */
  text: string;
}

export function statementOfferView(
  statement: {
    accountId: string;
    statementDate: string | null;
    paymentDueDate: string | null;
  },
  account:
    | { type: string; creditCardTerms?: CardTerms | null }
    | null
    | undefined,
  { t, locale }: Localizer,
): StatementDatesOffer | null {
  const terms = account?.type === 'credit' ? account.creditCardTerms : null;
  if (!terms) return null;
  const day = (value: string | null) => (value ? dayKeyOf(value) : null);
  const offer = statementDatesOffer(
    {
      statementDate: day(statement.statementDate),
      paymentDueDate: day(statement.paymentDueDate),
    },
    terms,
  );
  if (!offer) return null;
  const { current, proposed } = offer;
  return {
    target: {
      accountId: statement.accountId,
      terms,
      statementDate: current.statementDate,
      paymentDueDate: current.paymentDueDate,
      ownDates: false,
    },
    proposed: { ...proposed, scope: 'period' },
    text: t('cards.period.dates.offer.text', {
      cut: shortDate(proposed.statementDate, locale),
      due: shortDate(proposed.paymentDueDate, locale),
      currentCut: shortDate(current.statementDate, locale),
      currentDue: shortDate(current.paymentDueDate, locale),
    }),
  };
}

/** "Dejar las del periodo": its dates stay, and it isn't asked again. */
export const keepPeriodDates = (offer: StatementDatesOffer, run: GqlRunner) =>
  savePeriodDates(
    offer.target,
    {
      statementDate: offer.target.statementDate,
      paymentDueDate: offer.target.paymentDueDate,
      scope: 'period',
    },
    run,
  );
