import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import {
  catalogInput,
  catalogNameError,
  catalogParents,
  catalogTree,
  initialCatalogForm,
  movementsRetiredWith,
  type CatalogCategory,
} from './catalog';

const cat = (
  id: string,
  overrides: Partial<CatalogCategory> = {},
): CatalogCategory => ({
  id,
  nameEs: id,
  nameEn: `${id} (en)`,
  parentId: null,
  kind: 'expense',
  icon: null,
  retired: false,
  required: false,
  transactionCount: 0,
  ...overrides,
});

const CATALOG = [
  cat('Hogar', { icon: 'housing', transactionCount: 1 }),
  cat('Vieja', { retired: true }),
  cat('Comida', { icon: 'food' }),
  cat('Renta', { parentId: 'Hogar', transactionCount: 4 }),
  cat('Azotea', { parentId: 'Hogar', retired: true, transactionCount: 9 }),
  cat('Ingresos', { kind: 'income', icon: 'income' }),
];

describe('admin category catalog', () => {
  it('lists a kind in order, without the retired ones unless asked', () => {
    const tree = catalogTree(CATALOG, 'expense', 'es', false);
    assert.deepEqual(
      tree.map((g) => [g.name, g.children.map((c) => c.name)]),
      [
        ['Hogar', ['Renta']],
        ['Comida', []],
      ],
    );
    assert.equal(tree[0]!.children[0]!.iconKey, 'housing');
    const all = catalogTree(CATALOG, 'expense', 'es', true);
    assert.deepEqual(
      all.map((g) => g.name),
      ['Hogar', 'Comida', 'Vieja'],
    );
    assert.deepEqual(
      all[0]!.children.map((c) => c.name),
      ['Renta', 'Azotea'],
    );
  });

  it("names them in the admin's language, with the other one beside", () => {
    const [hogar] = catalogTree(CATALOG, 'expense', 'en', false);
    assert.equal(hogar!.name, 'Hogar (en)');
    assert.equal(hogar!.otherName, 'Hogar');
  });

  it('knows the ends of each list, retired ones apart', () => {
    const ends = catalogTree(CATALOG, 'expense', 'es', true).map((g) => [
      g.isFirst,
      g.isLast,
    ]);
    assert.deepEqual(ends, [
      [true, false],
      [false, true],
      [true, true],
    ]);
  });

  it('counts the movements of what retires together', () => {
    assert.equal(movementsRetiredWith(CATALOG, 'Hogar'), 5);
    assert.equal(movementsRetiredWith(CATALOG, 'Renta'), 4);
  });

  it('offers only main categories in use of the same kind as parents', () => {
    assert.deepEqual(
      catalogParents(CATALOG, 'expense', 'Comida').map((c) => c.id),
      ['Hogar'],
    );
  });

  it('checks names and sends the kind only for a new main category', () => {
    assert.equal(catalogNameError('  '), 'nameRequired');
    assert.equal(catalogNameError('x'.repeat(61)), 'nameTooLong');
    assert.equal(catalogNameError('Mascotas'), null);
    const form = {
      ...initialCatalogForm(null, { kind: 'income' }),
      nameEs: ' Becas ',
      nameEn: 'Grants',
    };
    const input = {
      nameEs: 'Becas',
      nameEn: 'Grants',
      parentId: null,
      icon: null,
    };
    assert.deepEqual(catalogInput(form, true), { ...input, kind: 'income' });
    assert.deepEqual(catalogInput(form, false), input);
    assert.deepEqual(catalogInput({ ...form, parentId: 'Ingresos' }, true), {
      ...input,
      parentId: 'Ingresos',
    });
  });
});
