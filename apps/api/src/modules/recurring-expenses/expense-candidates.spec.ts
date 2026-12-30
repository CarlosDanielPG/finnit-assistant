import { PrismaService } from '../../services/prisma.service';
import { findExpenseCandidates } from './expense-candidates';

const DAY = 86_400_000;

describe('findExpenseCandidates: search', () => {
  // The last 12 December, as the search looks one year back.
  const now = new Date();
  const december = new Date(Date.UTC(now.getUTCFullYear(), 11, 12, 18));
  if (december.getTime() > now.getTime()) {
    december.setUTCFullYear(december.getUTCFullYear() - 1);
  }
  const movement = (id: string, merchantName: string, txnDate: Date) => ({
    id,
    merchantName,
    description: null,
    txnDate,
    amount: 219,
    account: { name: 'Nómina' },
  });
  const findMany = jest
    .fn()
    .mockResolvedValue([
      movement('dic', 'NÉTFLIX.COM', december),
      movement('oct', 'NETFLIX.COM', new Date(december.getTime() - 60 * DAY)),
      movement('oxxo', 'OXXO', december),
    ]);
  const prisma = { transaction: { findMany } } as unknown as PrismaService;
  const search = async (text: string) =>
    (
      await findExpenseCandidates(
        prisma,
        'u1',
        {
          dueDate: december,
          expected: 219,
          variable: false,
          names: ['Netflix'],
          knownKeys: new Set(),
        },
        text,
      )
    ).map((c) => c.transactionId);

  it('finds loose words, the day and the amount, without accents', async () => {
    expect(await search('netflix dic')).toEqual(['dic']);
    expect((await search('netflix 219')).sort()).toEqual(['dic', 'oct']);
    expect(await search('12 diciembre oxxo')).toEqual(['oxxo']);
    const [[args]] = findMany.mock.calls as [[{ where: { userId: string } }]];
    expect(args.where.userId).toBe('u1');
  });
});
