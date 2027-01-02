import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { installmentDays } from './card-installments';
import {
  changePeriodDates,
  movedInstallments,
  resetPeriodDates,
  statementDatesOffer,
  type PeriodScope,
} from './card-period-dates';
import {
  addDays,
  cutoffFor,
  cycleFigures,
  cycleOf,
  cyclesBefore,
  dueDateAfter,
  nextDueOn,
  payingCycle,
  previousStatement,
  statementOn,
  type CardTerms,
} from './credit-card-cycle';

const TERMS: CardTerms = { statementDay: 12, paymentDueDay: 2 };

const change = (
  terms: CardTerms,
  period: string,
  statementDate: string,
  paymentDueDate: string,
  scope: PeriodScope = 'period',
) => changePeriodDates(terms, { period, statementDate, paymentDueDate, scope });
const ok = (result: ReturnType<typeof changePeriodDates>): CardTerms => {
  assert.equal(result.error, undefined);
  return result.terms!;
};
const cuts = (terms: CardTerms, today: string, count: number) =>
  cyclesBefore(today, terms, count).map((c) => c.statementDate);

describe('only one period', () => {
  const terms = ok(change(TERMS, '2026-12-12', '2026-12-15', '2027-01-05'));

  it('moves its cut-off and the next start, and nothing else', () => {
    assert.deepEqual(cyclesBefore('2027-01-20', terms, 4), [
      {
        periodStart: '2027-01-13',
        statementDate: '2027-02-12',
        paymentDueDate: '2027-03-02',
      },
      {
        periodStart: '2026-12-16',
        statementDate: '2027-01-12',
        paymentDueDate: '2027-02-02',
      },
      {
        periodStart: '2026-11-13',
        statementDate: '2026-12-15',
        paymentDueDate: '2027-01-05',
        ownDates: true,
      },
      {
        periodStart: '2026-10-13',
        statementDate: '2026-11-12',
        paymentDueDate: '2026-12-02',
      },
    ]);
    assert.equal(statementOn('2026-12-14', terms), '2026-12-15');
    assert.equal(statementOn('2026-12-16', terms), '2027-01-12');
    assert.equal(previousStatement('2027-01-12', terms), '2026-12-15');
    assert.equal(payingCycle('2026-12-20', terms).statementDate, '2026-12-15');
    assert.equal(cutoffFor('2027-01-05', terms), '2026-12-15');
    assert.equal(nextDueOn('2027-01-03', terms), '2027-01-05');
  });

  it('can close in another month', () => {
    const late = ok(
      change(
        { statementDay: 31, paymentDueDay: 20 },
        '2026-12-31',
        '2027-01-02',
        '2027-01-20',
      ),
    );
    assert.deepEqual(cuts(late, '2027-01-10', 3), [
      '2027-01-31',
      '2027-01-02',
      '2026-11-30',
    ]);
    const early = ok(
      change(
        { statementDay: 1, paymentDueDay: 20 },
        '2027-01-01',
        '2026-12-30',
        '2027-01-20',
      ),
    );
    assert.deepEqual(cuts(early, '2027-01-10', 3), [
      '2027-02-01',
      '2026-12-30',
      '2026-12-01',
    ]);
  });

  it('refuses dates over its neighbours', () => {
    assert.equal(
      change(TERMS, '2026-12-12', '2026-12-12', '2026-12-12').error,
      'dueBeforeCut',
    );
    assert.equal(
      change(TERMS, '2026-12-12', '2026-11-12', '2026-12-20').error,
      'beforePrevious',
    );
    // November's payment is due on December 2.
    assert.equal(
      change(TERMS, '2026-12-12', '2026-12-01', '2026-12-20').error,
      'beforePrevious',
    );
    assert.equal(
      change(TERMS, '2026-12-12', '2027-01-12', '2027-01-20').error,
      'afterNext',
    );
    assert.equal(
      change(TERMS, '2026-12-12', '2026-12-14', '2027-01-13').error,
      'dueAfterNext',
    );
  });

  it('goes back to the normal dates', () => {
    const back = ok(resetPeriodDates(terms, '2026-12-15'));
    assert.deepEqual(
      cyclesBefore('2027-01-20', back, 6),
      cyclesBefore('2027-01-20', TERMS, 6),
    );
  });

  it("wins over its statement's due date; without own dates the statement's wins", () => {
    const statement = {
      statementDate: '2026-12-15',
      paymentDueDate: '2027-01-03',
      periodStart: null,
      statementBalance: 100,
      noInterestPayment: 100,
      minimumPayment: null,
    };
    const input = {
      today: '2026-12-20',
      currentBalance: -100,
      movements: [],
      statement,
    };
    assert.equal(
      cycleFigures(cycleOf('2026-12-15', terms), input).paymentDueDate,
      '2027-01-05',
    );
    assert.equal(
      cycleFigures(cycleOf('2026-12-12', TERMS), {
        ...input,
        statement: { ...statement, statementDate: '2026-12-12' },
      }).paymentDueDate,
      '2027-01-03',
    );
  });
});

describe('that one and the following', () => {
  it('leaves the periods before as they were', () => {
    const terms = ok(
      change(TERMS, '2026-12-12', '2026-12-20', '2027-01-10', 'following'),
    );
    assert.deepEqual(
      [terms.statementDay, terms.paymentDueDay, terms.past],
      [20, 10, [{ untilMonth: '2026-12', statementDay: 12, paymentDueDay: 2 }]],
    );
    assert.deepEqual(cuts(terms, '2027-02-01', 5), [
      '2027-02-20',
      '2027-01-20',
      '2026-12-20',
      '2026-11-12',
      '2026-10-12',
    ]);
    assert.equal(dueDateAfter('2026-11-12', terms), '2026-12-02');
    assert.equal(dueDateAfter('2027-01-20', terms), '2027-02-10');
  });

  it('joins two periods when the new cut-off is in the next month', () => {
    const terms = ok(
      change(
        { statementDay: 28, paymentDueDay: 18 },
        '2026-12-28',
        '2027-01-05',
        '2027-01-25',
        'following',
      ),
    );
    assert.deepEqual(cuts(terms, '2027-02-01', 4), [
      '2027-02-05',
      '2027-01-05',
      '2026-11-28',
      '2026-10-28',
    ]);
    assert.equal(cycleOf('2027-01-05', terms).periodStart, '2026-11-29');
  });

  it('can change twice, and a change further back replaces the later ones', () => {
    const first = ok(
      change(TERMS, '2026-10-12', '2026-10-15', '2026-11-05', 'following'),
    );
    const second = ok(
      change(first, '2026-12-15', '2026-12-20', '2027-01-10', 'following'),
    );
    assert.deepEqual(cuts(second, '2027-01-01', 5), [
      '2027-01-20',
      '2026-12-20',
      '2026-11-15',
      '2026-10-15',
      '2026-09-12',
    ]);
    const again = ok(
      change(second, '2026-11-15', '2026-11-18', '2026-12-08', 'following'),
    );
    assert.deepEqual(cuts(again, '2027-01-01', 5), [
      '2027-01-18',
      '2026-12-18',
      '2026-11-18',
      '2026-10-15',
      '2026-09-12',
    ]);
  });

  it('keeps a day 31 that fell on the 30th when only the payment changes', () => {
    const terms = ok(
      change(
        { statementDay: 31, paymentDueDay: 20 },
        '2026-11-30',
        '2026-11-30',
        '2026-12-22',
        'following',
      ),
    );
    assert.deepEqual([terms.statementDay, terms.paymentDueDay], [31, 22]);
  });

  it('refuses a cut-off months away', () => {
    assert.equal(
      change(TERMS, '2026-12-12', '2027-02-12', '2027-03-02', 'following')
        .error,
      'followingMonth',
    );
    assert.equal(
      change(
        { statementDay: 1, paymentDueDay: 20 },
        '2027-01-01',
        '2026-12-30',
        '2027-01-20',
        'following',
      ).error,
      'followingMonth',
    );
  });
});

describe('cut-offs stay in order whatever the days', () => {
  it('each day falls in exactly one period', () => {
    for (const terms of [
      {
        statementDay: 20,
        paymentDueDay: 10,
        periods: [
          {
            month: '2026-12',
            statementDate: '2027-01-08',
            paymentDueDate: '2027-01-15',
          },
        ],
      },
      // The card's days changed later in "Editar": January's own cut-off is before it.
      {
        statementDay: 5,
        paymentDueDay: 25,
        periods: [
          {
            month: '2026-12',
            statementDate: '2027-01-08',
            paymentDueDate: '2027-01-15',
          },
        ],
      },
    ] as CardTerms[]) {
      let day = '2026-09-01';
      let cut = statementOn(day, terms);
      while (day < '2027-06-01') {
        const now = statementOn(day, terms);
        assert.ok(now >= day && now >= cut, `${day} ${now}`);
        if (now !== cut) assert.equal(previousStatement(now, terms), cut);
        cut = now;
        day = addDays(day, 1);
      }
    }
  });
});

describe('movedInstallments', () => {
  const plan = (days: string[]) => days.map((day) => ({ day }));
  const days = (moves: ReturnType<typeof movedInstallments>) =>
    moves.map((m) => [m.item.day, m.day]);

  it('follows the cut-off that bills it, earlier or later, and leaves the rest', () => {
    const items = plan(installmentDays('2026-11-01', 4, TERMS));
    const earlier = ok(change(TERMS, '2026-12-12', '2026-12-10', '2027-01-02'));
    assert.deepEqual(days(movedInstallments(items, TERMS, earlier)), [
      ['2026-12-12', '2026-12-10'],
    ]);
    const later = ok(
      change(TERMS, '2026-12-12', '2026-12-20', '2027-01-10', 'following'),
    );
    assert.deepEqual(days(movedInstallments(items, TERMS, later)), [
      ['2026-12-12', '2026-12-20'],
      ['2027-01-12', '2027-01-20'],
      ['2027-02-12', '2027-02-20'],
    ]);
    assert.deepEqual(
      days(movedInstallments(plan(['2026-12-20']), later, TERMS)),
      [['2026-12-20', '2026-12-12']],
    );
  });

  it('bills one per cut-off when two periods become one', () => {
    const before = { statementDay: 28, paymentDueDay: 18 };
    const after = ok(
      change(before, '2026-12-28', '2027-01-05', '2027-01-25', 'following'),
    );
    assert.deepEqual(
      days(
        movedInstallments(
          plan(['2026-11-28', '2026-12-28', '2027-01-28', '2027-02-28']),
          before,
          after,
        ),
      ),
      [
        ['2026-12-28', '2027-01-05'],
        ['2027-01-28', '2027-02-05'],
        ['2027-02-28', '2027-03-05'],
      ],
    );
  });
});

describe('statementDatesOffer', () => {
  it('asks only when the cut-off is another one', () => {
    assert.equal(
      statementDatesOffer(
        { statementDate: '2026-12-12', paymentDueDate: '2027-01-03' },
        TERMS,
      ),
      null,
    );
    assert.equal(
      statementDatesOffer({ statementDate: null, paymentDueDate: null }, TERMS),
      null,
    );
    assert.deepEqual(
      statementDatesOffer(
        { statementDate: '2026-12-14', paymentDueDate: '2027-01-04' },
        TERMS,
      ),
      {
        current: {
          month: '2026-12',
          statementDate: '2026-12-12',
          paymentDueDate: '2027-01-02',
        },
        proposed: { statementDate: '2026-12-14', paymentDueDate: '2027-01-04' },
      },
    );
    const first = statementDatesOffer(
      { statementDate: '2027-01-02', paymentDueDate: null },
      { statementDay: 31, paymentDueDay: 20 },
    );
    assert.deepEqual(
      [first?.current.month, first?.proposed.paymentDueDate],
      ['2026-12', '2027-01-22'],
    );
  });

  it('never again for a period whose dates the user set', () => {
    const kept = ok(change(TERMS, '2026-12-12', '2026-12-12', '2027-01-02'));
    assert.equal(
      statementDatesOffer(
        { statementDate: '2026-12-14', paymentDueDate: '2027-01-04' },
        kept,
      ),
      null,
    );
  });
});
