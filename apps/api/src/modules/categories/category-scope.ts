import type { Prisma } from '@finnit/database';

/**
 * The categories a user can use: the global catalog (userId null,
 * isDefault) and their own. Hidden catalog entries are included: movements
 * that already have them keep showing them and can still be assigned one.
 * So are the ones an admin retired.
 */
export function visibleCategoryWhere(
  userId: string,
): Prisma.CategoryWhereInput {
  return { OR: [{ userId }, { userId: null, isDefault: true }] };
}

/**
 * What the pickers and suggestions offer: the visible categories minus the
 * ones the user hid and the ones an admin retired from the catalog.
 */
export function pickableCategoryWhere(
  userId: string,
): Prisma.CategoryWhereInput {
  return {
    AND: [
      visibleCategoryWhere(userId),
      { retiredAt: null },
      { hiddenBy: { none: { userId } } },
    ],
  };
}

/**
 * Movements that count in income/expense totals, reports and charts: the
 * ones without a category or whose category the user didn't leave out
 * ("no cuenta en sumas"), except a card purchase the bank reversed when it
 * moved to installments (its plan has the reversal linked: the installments
 * count instead). Put it in an `AND`, it carries its own `AND`/`OR`.
 */
export function countedInTotalsWhere(): Prisma.TransactionWhereInput {
  return {
    AND: [
      {
        OR: [
          { categoryId: null },
          { category: { is: { excludeFromTotals: false } } },
        ],
      },
      {
        NOT: { debtPurchase: { is: { reversalTransactionId: { not: null } } } },
      },
    ],
  };
}
