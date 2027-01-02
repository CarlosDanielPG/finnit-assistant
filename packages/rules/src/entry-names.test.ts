import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { usedEntryNames, type NamedMovement } from './entry-names';

const movement = (patch: Partial<NamedMovement>): NamedMovement => ({
  aliasName: null,
  aliasDisplayName: null,
  merchantName: null,
  manual: true,
  date: '2026-11-01',
  ...patch,
});

describe('usedEntryNames', () => {
  it('orders by use, then by the last time, one per name', () => {
    assert.deepEqual(
      usedEntryNames([
        movement({ merchantName: 'OXXO' }),
        movement({ merchantName: 'Oxxo ', date: '2026-11-05' }),
        movement({ merchantName: 'Farmacia', date: '2026-11-02' }),
        movement({ merchantName: 'Tintorería', date: '2026-11-09' }),
      ]),
      ['Oxxo', 'Tintorería', 'Farmacia'],
    );
  });

  it("takes the user's names, never a bank's text nobody renamed", () => {
    assert.deepEqual(
      usedEntryNames([
        movement({ manual: false, merchantName: 'MERPAGO*UBER 123' }),
        movement({
          manual: false,
          merchantName: 'AMZN 1',
          aliasDisplayName: 'Amazon',
        }),
        movement({
          manual: false,
          merchantName: 'X',
          aliasDisplayName: 'Amazon',
          aliasName: 'Regalo',
        }),
        movement({ merchantName: '  ' }),
      ]),
      ['Amazon', 'Regalo'],
    );
  });

  it('keeps only the most used', () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      movement({ merchantName: `Tienda ${i}` }),
    );
    assert.equal(usedEntryNames(many, 3).length, 3);
  });
});
