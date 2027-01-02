import {
  CategoryKind,
  ImportedLineKind,
  TransactionType,
  type ImportedTransaction,
} from '@finnit/database';

import type { PrismaService } from '../../services/prisma.service';
import { categoryForName } from '../categorization/entry-category';
import { DEBIT_KINDS } from '../statements/parsing/parsed-statement';
import { lineNameOf, lineRawOf } from './screenshot-line-raw';

type Line = Pick<
  ImportedTransaction,
  'kind' | 'merchant' | 'raw' | 'matchedOccurrenceId'
>;

/** Expense or income; null for what has no category (a card's payment, a refund). */
function typeOf(kind: ImportedLineKind) {
  if (DEBIT_KINDS.has(kind)) return TransactionType.expense;
  return kind === ImportedLineKind.deposit ? TransactionType.income : null;
}

/**
 * The category a line would get as it is now: the payment's it pays, else
 * what the user's rules, automatic names and history give its name and then
 * the bank's text (the new movement form's chain, never AI). Null when
 * nothing points to one.
 */
export async function lineCategory(
  prisma: PrismaService,
  userId: string,
  line: Line,
): Promise<string | null> {
  const type = typeOf(line.kind);
  if (!type) return null;
  const raw = lineRawOf(line.raw);
  // `pays: null` is the user saying it pays nothing.
  const occurrenceId =
    raw.pays === null ? null : (raw.pays?.id ?? line.matchedOccurrenceId);
  if (occurrenceId && type === TransactionType.expense) {
    const occurrence = await prisma.recurringOccurrence.findFirst({
      where: { id: occurrenceId, recurringExpense: { userId } },
      select: { recurringExpense: { select: { categoryId: true } } },
    });
    const categoryId = occurrence?.recurringExpense.categoryId;
    if (categoryId) return categoryId;
  }
  const names = new Set([lineNameOf(line), line.merchant]);
  for (const name of names) {
    if (!name) continue;
    const found = await categoryForName(prisma, userId, name, type);
    if (found && (await isOfType(prisma, found.categoryId, type))) {
      return found.categoryId;
    }
  }
  return null;
}

/** Whether a category is one of the line's direction (expenses or income). */
export async function fitsLine(
  prisma: PrismaService,
  categoryId: string,
  kind: ImportedLineKind,
): Promise<boolean> {
  const type = typeOf(kind);
  return type !== null && isOfType(prisma, categoryId, type);
}

async function isOfType(
  prisma: PrismaService,
  categoryId: string,
  type: TransactionType,
) {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { kind: true },
  });
  return (
    category?.kind ===
    (type === TransactionType.income
      ? CategoryKind.income
      : CategoryKind.expense)
  );
}
