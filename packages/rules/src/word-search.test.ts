import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { matchesWords, movementMatches } from './word-search';

describe('matchesWords', () => {
  it('finds loose words in any order, without accents or punctuation', () => {
    assert.ok(matchesWords('netflix dic', 'Netflix · 12 dic'));
    assert.ok(matchesWords('DIC netflix', 'Netflix · 12 dic'));
    assert.ok(matchesWords('  telefono · 12 ', 'Teléfono', '12 dic'));
    assert.ok(matchesWords('uber', 'MERPAGO*UBERTRIP'));
    assert.ok(matchesWords('netflix diciembre', 'Netflix · 12 dic'));
    assert.ok(!matchesWords('dicen', 'Netflix · 12 dic'));
    assert.ok(matchesWords('', 'Netflix'));
  });

  it('needs every word, and short ones at the start of a word', () => {
    assert.ok(!matchesWords('netflix nov', 'Netflix · 12 dic'));
    assert.ok(!matchesWords('dic', 'Médico'));
    assert.ok(!matchesWords('netflix', null, undefined));
  });
});

describe('movementMatches', () => {
  const netflix = {
    texts: ['NETFLIX.COM', null],
    day: new Date('2026-12-12T00:00:00.000Z'),
    amount: 219,
  };
  it('also by its day, in either language, and its amount', () => {
    for (const query of [
      'netflix dic',
      'netflix december',
      '12 dic',
      'netflix 219',
      'netflix 219.00',
    ]) {
      assert.ok(movementMatches(query, netflix), query);
    }
    assert.ok(!movementMatches('netflix enero', netflix));
  });
});
