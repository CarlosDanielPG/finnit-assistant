// Changing a card period's dates against a real, throwaway database
// (migrated with `prisma migrate deploy`). Skipped unless
// LOANS_TEST_DATABASE_URL is set:
//   LOANS_TEST_DATABASE_URL=postgresql://…/finnit_loans_check pnpm jest card-period-dates.integration
import { Test, TestingModule } from '@nestjs/testing';
import {
  AccountType,
  DebtKind,
  LoanType,
  RecurringFrequency,
  RecurringTrackingMode,
  RecurringExpenseKind,
  TransactionSource,
  TransactionType,
} from '@finnit/database';

import { PrismaService } from '../../services/prisma.service';
import { CardPeriodDatesService } from './card-period-dates.service';
import { dayKey } from './credit-card-cycle';
import { CreditCardsService } from './credit-cards.service';
import { CardPeriodScope } from './dto/credit-card.dto';

jest.mock('../../common/utils/local-date.util', () => ({
  ...jest.requireActual<object>('../../common/utils/local-date.util'),
  localToday: () => new Date('2026-12-20T00:00:00Z'),
}));

const DATABASE_URL = process.env.LOANS_TEST_DATABASE_URL;
const date = (day: string) => new Date(`${day}T00:00:00Z`);

(DATABASE_URL ? describe : describe.skip)(
  "card period's dates (integration)",
  () => {
    let moduleRef: TestingModule;
    let prisma: PrismaService;
    let service: CardPeriodDatesService;
    let cards: CreditCardsService;
    let userId: string;
    let accountId: string;
    let expenseId: string;

    beforeAll(async () => {
      process.env.DATABASE_URL = DATABASE_URL;
      moduleRef = await Test.createTestingModule({
        providers: [PrismaService, CreditCardsService, CardPeriodDatesService],
      }).compile();
      prisma = moduleRef.get(PrismaService);
      await prisma.$connect();
      service = moduleRef.get(CardPeriodDatesService);
      cards = moduleRef.get(CreditCardsService);
      userId = (
        await prisma.user.create({
          data: { name: 'Periods', email: `periods-${Date.now()}@test.local` },
        })
      ).id;
    });

    beforeEach(async () => {
      accountId = (
        await prisma.account.create({
          data: {
            userId,
            type: AccountType.credit,
            name: `Card ${Math.random()}`,
            currency: 'MXN',
            balanceCurrent: -700,
            creditCardTerms: { create: { statementDay: 12, paymentDueDay: 2 } },
          },
        })
      ).id;
      await prisma.transaction.createMany({
        data: [
          { amount: 500, day: '2026-12-05' },
          { amount: 200, day: '2026-12-14' },
        ].map(({ amount, day }) => ({
          userId,
          accountId,
          type: TransactionType.expense,
          source: TransactionSource.manual,
          amount,
          balanceEffect: -amount,
          currency: 'MXN',
          txnDate: date(day),
        })),
      });
      const debt = await prisma.debt.create({
        data: {
          userId,
          name: 'Pantalla',
          kind: DebtKind.loan,
          loanType: LoanType.card_installments,
          principal: 300,
          startDate: date('2026-11-20'),
          installmentsTotal: 3,
          installmentAmount: 100,
          linkedAccountId: accountId,
          recurringExpense: {
            create: {
              userId,
              accountId,
              name: `Pantalla ${accountId}`,
              kind: RecurringExpenseKind.installment,
              amount: 100,
              currency: 'MXN',
              frequency: RecurringFrequency.monthly,
              trackingMode: RecurringTrackingMode.automatic,
              startDate: date('2026-12-12'),
              occurrences: {
                create: ['2026-12-12', '2027-01-12', '2027-02-12'].map(
                  (day) => ({ dueDate: date(day), expectedAmount: 100 }),
                ),
              },
            },
          },
        },
        include: { recurringExpense: true },
      });
      expenseId = debt.recurringExpense!.id;
    });

    afterAll(async () => {
      await prisma.$disconnect();
      await moduleRef.close();
    });

    const installments = async () =>
      (
        await prisma.recurringOccurrence.findMany({
          where: { recurringExpenseId: expenseId },
          orderBy: { dueDate: 'asc' },
        })
      ).map((o) => dayKey(o.dueDate));
    const cuts = async () =>
      (await cards.periods(userId, accountId, 4)).edges.map((e) => e.cursor);

    it('moves one period, its figures and its installment, and puts them back', async () => {
      const before = await cards.period(userId, accountId, '2026-12-12');
      expect([before?.balanceAtStatement, before?.ownDates]).toEqual([
        500,
        false,
      ]);

      const moved = await service.set(userId, {
        accountId,
        period: '2026-12-12',
        statementDate: '2026-12-15',
        paymentDueDate: '2027-01-05',
        scope: CardPeriodScope.period,
      });
      // The purchase of the 14th closes in this period now.
      expect(moved).toMatchObject({
        statementDate: date('2026-12-15'),
        paymentDueDate: date('2027-01-05'),
        periodStart: date('2026-11-13'),
        balanceAtStatement: 700,
        installmentsInCycle: 100,
        ownDates: true,
      });
      expect(await cuts()).toEqual([
        '2027-01-12',
        '2026-12-15',
        '2026-11-12',
        '2026-10-12',
      ]);
      expect(await installments()).toEqual([
        '2026-12-15',
        '2027-01-12',
        '2027-02-12',
      ]);

      const back = await service.reset(userId, {
        accountId,
        period: '2026-12-15',
      });
      expect(back).toMatchObject({
        statementDate: date('2026-12-12'),
        ownDates: false,
        balanceAtStatement: 500,
      });
      expect(await installments()).toEqual([
        '2026-12-12',
        '2027-01-12',
        '2027-02-12',
      ]);
      expect(
        await prisma.syncTombstone.count({
          where: { userId, rowId: `${accountId}#2026-12` },
        }),
      ).toBe(1);
    });

    it('changes that period and the following, never the ones before', async () => {
      await service.set(userId, {
        accountId,
        period: '2026-12-12',
        statementDate: '2026-12-18',
        paymentDueDate: '2027-01-08',
        scope: CardPeriodScope.following,
      });
      expect(await cuts()).toEqual([
        '2027-01-18',
        '2026-12-18',
        '2026-11-12',
        '2026-10-12',
      ]);
      expect(await installments()).toEqual([
        '2026-12-18',
        '2027-01-18',
        '2027-02-18',
      ]);
      const terms = await prisma.creditCardTerms.findUniqueOrThrow({
        where: { accountId },
        include: { past: true },
      });
      expect(terms).toMatchObject({
        statementDay: 18,
        paymentDueDay: 8,
        past: [{ untilMonth: '2026-12', statementDay: 12, paymentDueDay: 2 }],
      });
      expect(terms.version).toBeGreaterThan(1);
    });

    it('refuses overlapping dates and cards of other users', async () => {
      const input = {
        accountId,
        period: '2026-12-12',
        statementDate: '2026-11-10',
        paymentDueDate: '2026-12-10',
        scope: CardPeriodScope.period,
      };
      await expect(service.set(userId, input)).rejects.toMatchObject({
        extensions: { reason: 'cardPeriodDates.beforePrevious' },
      });
      await expect(service.set('someone-else', input)).rejects.toThrow(
        'Account not found',
      );
      await expect(
        service.set(userId, { ...input, statementDate: '2027-02-30' }),
      ).rejects.toThrow('is not a date');
      expect(await installments()).toHaveLength(3);
    });
  },
);
