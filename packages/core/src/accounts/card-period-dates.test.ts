import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { cardDatesIn } from '../recurring/view';
import type { ApiAccount } from '../finance/types';
import { testLocalizer } from '../i18n/testing';
import {
  keepPeriodDates,
  periodDatesErrorMessage,
  periodDatesProblem,
  samePeriodDates,
  savePeriodDates,
  statementOfferView,
  type PeriodDatesForm,
  type PeriodDatesTarget,
} from './card-period-dates';

const l = testLocalizer('es');
const terms = { statementDay: 12, paymentDueDay: 2 };
const target: PeriodDatesTarget = {
  accountId: 'card',
  terms,
  statementDate: '2026-12-12',
  paymentDueDate: '2027-01-02',
  ownDates: false,
};
const form = (patch: Partial<PeriodDatesForm> = {}): PeriodDatesForm => ({
  statementDate: '2026-12-15',
  paymentDueDate: '2027-01-05',
  scope: 'period',
  ...patch,
});

describe("a card period's dates", () => {
  it('says why the dates can not be used', () => {
    assert.equal(periodDatesProblem(form(), target), null);
    assert.equal(
      periodDatesProblem(form({ statementDate: '' }), target),
      'required',
    );
    assert.equal(
      periodDatesProblem(form({ paymentDueDate: '2026-12-15' }), target),
      'dueBeforeCut',
    );
    assert.equal(
      periodDatesProblem(
        form({ statementDate: '2027-01-12', paymentDueDate: '2027-01-20' }),
        target,
      ),
      'afterNext',
    );
    const own = { statementDate: '2026-12-12', paymentDueDate: '2027-01-02' };
    assert.equal(samePeriodDates(form(own), target), true);
    assert.equal(
      samePeriodDates(form({ ...own, scope: 'following' }), target),
      false,
    );
  });

  it("puts the API's reason in the user's words", () => {
    assert.match(
      periodDatesErrorMessage(
        Object.assign(new Error('x'), { reason: 'cardPeriodDates.afterNext' }),
        l.t,
      ),
      /periodo siguiente/,
    );
  });

  it('sends the period by its cut-off and answers the new one', async () => {
    const sent: unknown[] = [];
    const cut = await savePeriodDates(target, form(), (async (
      _q: string,
      v: unknown,
    ) => {
      sent.push(v);
      return {
        setCardPeriodDates: { statementDate: '2026-12-15T00:00:00.000Z' },
      };
    }) as never);
    assert.equal(cut, '2026-12-15');
    assert.deepEqual(sent, [
      { input: { accountId: 'card', period: '2026-12-12', ...form() } },
    ]);
  });

  it('asks about a statement that closes on another day', async () => {
    const statement = {
      accountId: 'card',
      statementDate: '2026-12-15T00:00:00.000Z',
      paymentDueDate: '2027-01-05T00:00:00.000Z',
    };
    const account = { type: 'credit', creditCardTerms: terms };
    const offer = statementOfferView(statement, account, l)!;
    assert.deepEqual(offer.proposed, form());
    assert.match(offer.text, /15 dic.*5 ene.*12 dic.*2 ene/);

    // Same cut-off, another kind of account or no terms: nothing to ask.
    assert.equal(
      statementOfferView(
        { ...statement, statementDate: '2026-12-12' },
        account,
        l,
      ),
      null,
    );
    assert.equal(
      statementOfferView(statement, { ...account, type: 'debit' }, l),
      null,
    );
    assert.equal(statementOfferView(statement, { type: 'credit' }, l), null);

    // Kept: the period's own dates from now on, and it isn't asked again.
    let input: Record<string, unknown> = {};
    await keepPeriodDates(offer, (async (
      _q: string,
      v: { input: Record<string, unknown> },
    ) => {
      input = v.input;
      return {
        setCardPeriodDates: { statementDate: '2026-12-12T00:00:00.000Z' },
      };
    }) as never);
    assert.equal(input.statementDate, '2026-12-12');
    assert.equal(input.scope, 'period');
    const kept = {
      ...terms,
      periods: [
        {
          month: '2026-12',
          statementDate: '2026-12-12',
          paymentDueDate: '2027-01-02',
        },
      ],
    };
    assert.equal(
      statementOfferView(
        statement,
        { type: 'credit', creditCardTerms: kept },
        l,
      ),
      null,
    );
  });

  it("puts the period's own dates in the calendar and the widget", () => {
    const account = {
      id: 'card',
      name: 'Oro',
      type: 'credit',
      archived: false,
      metadata: null,
      creditCardTerms: {
        ...terms,
        periods: [
          {
            month: '2026-12',
            statementDate: '2026-12-15',
            paymentDueDate: '2027-01-05',
          },
        ],
      },
    } as unknown as ApiAccount;
    const days = cardDatesIn(
      [account],
      { start: '2026-12-01', end: '2027-01-31' },
      l.t,
    );
    assert.deepEqual(
      days.map((d) => `${d.kind} ${d.day}`),
      [
        'payment 2026-12-02',
        'statement 2026-12-15',
        'payment 2027-01-05',
        'statement 2027-01-12',
      ],
    );
  });
});
