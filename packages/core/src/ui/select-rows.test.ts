import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import {
  openingOffset,
  selectRowOffsets,
  selectRows,
  type SelectRowOption,
} from './select-rows';

const options: SelectRowOption[] = [
  { value: '', label: 'Sin categoría' },
  { value: 'food', label: 'Comida', group: 'Comida' },
  { value: 'cafe', label: 'Café', group: 'Comida' },
  { value: 'bus', label: 'Camión', group: 'Transporte' },
];
const labels = (query: string) =>
  selectRows(options, query).map((row) =>
    row.kind === 'heading'
      ? `# ${row.label}`
      : row.option.label + (row.hint ? ` (${row.hint})` : ''),
  );

describe('selectRows', () => {
  it('puts the options under their group, as given', () => {
    assert.deepEqual(labels(''), [
      'Sin categoría',
      '# Comida',
      'Comida',
      'Café',
      '# Transporte',
      'Camión',
    ]);
  });

  it('searches without accents, best match first, with the group beside', () => {
    assert.deepEqual(labels('cafe'), ['Café (Comida)']);
    // Its own name first, then what hangs from it.
    assert.deepEqual(labels('comida'), ['Comida', 'Café (Comida)']);
    assert.deepEqual(labels('zzz'), []);
  });

  it('finds loose words, also in the second line', () => {
    const payments = [
      { value: '1', label: 'Netflix · 12 nov', hint: '$219.00' },
      { value: '2', label: 'Netflix · 12 dic', hint: '$219.00' },
      {
        value: '3',
        label: 'Préstamo auto · 15 dic',
        hint: '$4,000 · Préstamo',
      },
    ];
    const found = (query: string) =>
      selectRows(payments, query).map((row) => row.key);
    assert.deepEqual(found('netflix dic'), ['o:2']);
    assert.deepEqual(found('dic prestamo'), ['o:3']);
  });
});

describe('openingOffset', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    value: String(i),
    label: `Opción ${i}`,
  }));
  const rows = selectRows(many, '');
  const offsets = selectRowOffsets(rows);

  it('centers the chosen option, without passing the ends', () => {
    assert.equal(offsets.at(-1), 30 * 48);
    assert.equal(openingOffset(rows, offsets, '15', 480), 15 * 48 + 24 - 240);
    assert.equal(openingOffset(rows, offsets, '1', 480), 0);
    assert.equal(openingOffset(rows, offsets, '29', 480), 30 * 48 - 480);
    assert.equal(openingOffset(rows, offsets, null, 480), 0);
  });

  it('follows the system font size', () => {
    assert.equal(selectRowOffsets(rows, 1.5).at(-1), 30 * 72);
    assert.equal(selectRowOffsets(rows, 0.8).at(-1), 30 * 48);
  });
});
