import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { testLocalizer } from '@finnit/core/i18n/testing';
import { creditUsage } from '@finnit/rules/card-installments';

import {
  buildCreditUsageView,
  creditUsagesOf,
  creditUsagesRequest,
} from './credit-usage';
import { buildAccounts, creditUsedPercent, withCreditUsage } from './view';
import type { BankConnectionInfo } from './view';

const es = testLocalizer('es');

describe('credit used, split', () => {
  it('adds the installments the card does not have yet to what it owes', () => {
    // Owes 32,887.02: 5,098 still to bill of a purchase charged whole, the
    // rest one-off; 5,416.47 more of purchases billed month by month.
    const view = buildCreditUsageView(
      {
        used: 32887.02,
        installments: 5098,
        oneOff: 27789.02,
        outside: 5416.47,
        plans: 10,
      },
      'MXN',
      77000,
      es,
    )!;
    assert.match(view.total, /38,303\.49/);
    assert.match(view.oneOff, /27,789\.02/);
    assert.match(view.installments, /10,514\.47/);
    assert.equal(view.oneOffPercent + view.installmentsPercent, 100);
    assert.equal(view.ofLimit?.total, 50);
    assert.equal(view.plans, 10);
  });

  it('has nothing to split without purchases in installments', () => {
    assert.equal(
      buildCreditUsageView(
        { used: 4000, installments: 0, oneOff: 4000, outside: 0, plans: 0 },
        'MXN',
        null,
        es,
      ),
      null,
    );
  });
});

describe('credit available with installments billed month by month', () => {
  const card = (limit: number | null, connections: BankConnectionInfo[] = []) =>
    buildAccounts(
      [
        {
          id: 'tdc',
          name: 'Oro',
          type: 'credit',
          currency: 'MXN',
          balanceCurrent: -3000,
          archived: false,
          metadata: { bank: null, last4: null, creditLimit: limit },
          creditCardTerms: null,
        },
      ],
      connections,
      es,
    )[0]!;
  // Owes 3,000 and 6,000 more in installments the card hasn't billed.
  const usage = {
    ...creditUsage(3000, [{ charged: false, remaining: 6000 }]),
    plans: 1,
  };

  it('takes them from the limit the user typed', () => {
    const shown = withCreditUsage(card(20000), usage, es);
    assert.equal(shown.credit?.used, 9000);
    assert.equal(shown.credit?.owed, 3000);
    assert.equal(shown.credit?.available, '$11,000.00');
    assert.equal(creditUsedPercent(shown), 45);
    // The same figures as "Crédito utilizado".
    const split = buildCreditUsageView(usage, 'MXN', 20000, es)!;
    assert.equal(split.total, '$9,000.00');
    assert.equal(split.ofLimit?.total, 45);
  });

  it('does not count twice a purchase the balance already has whole', () => {
    const whole = {
      ...creditUsage(3000, [{ charged: true, remaining: 2000 }]),
      plans: 1,
    };
    const shown = withCreditUsage(card(20000), whole, es);
    assert.equal(shown.credit?.used, 3000);
    assert.equal(shown.credit?.available, '$17,000.00');
  });

  it("keeps the bank's own available credit, and never goes below zero", () => {
    const bank = (availableCredit: number | null) => [
      {
        institution: 'Banamex',
        accounts: [
          {
            accountId: 'tdc',
            name: 'Oro',
            mask: null,
            creditLimit: 20000,
            availableCredit,
          },
        ],
      } as BankConnectionInfo,
    ];
    const available = (
      limit: number | null,
      connections?: BankConnectionInfo[],
    ) => withCreditUsage(card(limit, connections), usage, es).credit?.available;
    assert.equal(available(null, bank(10500)), '$10,500.00');
    assert.equal(available(null, bank(null)), '$11,000.00');
    assert.equal(available(5000), '$0.00');
    assert.equal(available(null), null);
  });

  it('asks for every card at once', () => {
    const { query, variables } = creditUsagesRequest(['a', 'b']);
    assert.match(query, /\$c0: String!, \$c1: String!/);
    assert.match(query, /c1: creditUsage\(accountId: \$c1\)/);
    assert.deepEqual(variables, { c0: 'a', c1: 'b' });
    const byCard = creditUsagesOf(['a', 'b'], { c0: null, c1: usage });
    assert.equal(byCard.get('a'), null);
    assert.equal(byCard.get('b')?.outside, 6000);
  });
});
