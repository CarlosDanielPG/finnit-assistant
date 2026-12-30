import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { matchingNames } from './entry-names';

const NAMES = ['Oxxo', 'Farmacia San Pablo', 'Pablo', 'Tintorería', 'Pan'];

describe('matchingNames', () => {
  it('offers the best matches while typing, without accents', () => {
    assert.deepEqual(matchingNames(NAMES, 'pa'), [
      'Pablo',
      'Pan',
      'Farmacia San Pablo',
    ]);
    assert.deepEqual(matchingNames(NAMES, 'tintoreria'), ['Tintorería']);
    assert.deepEqual(matchingNames(NAMES, 'san far'), ['Farmacia San Pablo']);
    assert.equal(matchingNames(NAMES, 'pa', 1).length, 1);
  });

  it('offers nothing before typing or once the name is written', () => {
    assert.deepEqual(matchingNames(NAMES, ' '), []);
    assert.deepEqual(matchingNames(NAMES, 'Pablo '), []);
    assert.deepEqual(matchingNames(NAMES, 'zzz'), []);
  });
});
