import { lineNameOf, renameLine } from './screenshot-line-raw';

const read = { merchant: 'UBER *EATS MX', raw: { review: [], index: 0 } };

describe('renameLine', () => {
  it("keeps the bank's text and the user's name apart", () => {
    const change = renameLine(read, '  Cena del viernes ');
    expect(change).toEqual({ raw: { name: 'Cena del viernes' } });
    expect(
      lineNameOf({ ...read, raw: { review: [], index: 0, ...change.raw } }),
    ).toBe('Cena del viernes');
  });

  it("brings the bank's name back when cleared or typed again", () => {
    expect(renameLine(read, '')).toEqual({ raw: { name: null } });
    expect(renameLine(read, 'UBER *EATS MX')).toEqual({ raw: { name: null } });
    expect(lineNameOf(read)).toBe('UBER *EATS MX');
  });

  it('with no text read, what is typed is the text (also when corrected)', () => {
    const first = renameLine({ merchant: null, raw: null }, 'Oxo');
    expect(first).toEqual({
      merchant: 'Oxo',
      raw: { name: null, merchantTyped: true },
    });
    expect(
      renameLine(
        { merchant: 'Oxo', raw: { review: [], index: 0, ...first.raw } },
        'Oxxo',
      ).merchant,
    ).toBe('Oxxo');
  });
});
