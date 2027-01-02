import { Injectable } from '@nestjs/common';
import { CategoryKind, Prisma, TranslationSource } from '@finnit/database';
import {
  NotFoundError,
  ValidationError,
} from '../../common/exceptions/graphql-error.exception';
import { PrismaService } from '../../services/prisma.service';
import { REQUIRED_CATEGORY_KEYS } from '../auth/default-categories';
import {
  CatalogCategory,
  CatalogMove,
  CreateCatalogCategoryInput,
  UpdateCatalogCategoryInput,
} from './dto/catalog-category.dto';

/** The shared catalog: nobody's own categories. */
const CATALOG = { userId: null, isDefault: true } as const;

const byOrder: Prisma.CategoryOrderByWithRelationInput[] = [
  { sortOrder: 'asc' },
  { name: 'asc' },
];

const select = {
  id: true,
  key: true,
  name: true,
  parentId: true,
  kind: true,
  icon: true,
  sortOrder: true,
  retiredAt: true,
  translations: { select: { locale: true, name: true } },
} satisfies Prisma.CategorySelect;

type CatalogRow = Prisma.CategoryGetPayload<{ select: typeof select }>;

/**
 * The global category catalog, managed by admins: it is every user's, so a
 * change reaches everyone at once (and the phones on their next sync).
 * Nothing is ever deleted, since movements, budgets and rules point at
 * these rows: an admin retires a category, and it stops being offered.
 * Every change sets `catalogEditedAt`, which keeps the start-up sync with
 * default-categories.ts from undoing it.
 */
@Injectable()
export class CatalogAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<CatalogCategory[]> {
    const [rows, used] = await Promise.all([
      this.rows(),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { category: { is: CATALOG } },
        _count: { _all: true },
      }),
    ]);
    const counts = new Map(used.map((u) => [u.categoryId, u._count._all]));
    return rows.map((row) => ({
      id: row.id,
      nameEs: nameIn(row, 'es'),
      nameEn: nameIn(row, 'en'),
      parentId: row.parentId,
      kind: row.kind,
      icon: row.icon,
      retired: row.retiredAt !== null,
      required: isRequired(row, rows),
      transactionCount: counts.get(row.id) ?? 0,
    }));
  }

  async create(input: CreateCatalogCategoryInput): Promise<CatalogCategory[]> {
    const rows = await this.rows();
    const names = namesOf(input);
    assertNamesFree(rows, names);
    const parent = input.parentId ? mainCategory(rows, input.parentId) : null;
    await this.prisma.category.create({
      data: {
        ...CATALOG,
        name: names.en,
        parentId: parent?.id ?? null,
        kind: parent?.kind ?? input.kind ?? CategoryKind.expense,
        icon: input.icon ?? null,
        sortOrder: lastPlace(rows, parent?.id ?? null),
        catalogEditedAt: new Date(),
        translations: {
          create: (['en', 'es'] as const).map((locale) => ({
            locale,
            name: names[locale],
            source: TranslationSource.user,
          })),
        },
      },
    });
    return this.list();
  }

  /** Names, icon and main category. Its kind stays: movements depend on it. */
  async update(
    id: string,
    input: UpdateCatalogCategoryInput,
  ): Promise<CatalogCategory[]> {
    const rows = await this.rows();
    const row = find(rows, id);
    const names = namesOf(input);
    assertNamesFree(rows, names, id);

    const parentId =
      input.parentId === undefined ? row.parentId : input.parentId || null;
    const moved = parentId !== row.parentId;
    if (moved && parentId) {
      if (parentId === id) {
        throw new ValidationError('Category cannot be its own parent');
      }
      const parent = mainCategory(rows, parentId);
      if (parent.kind !== row.kind) {
        throw new ValidationError(
          'Move it under a category of the same kind (spending or income)',
        );
      }
      // Users' own subcategories count too: two levels at most.
      if (await this.prisma.category.count({ where: { parentId: id } })) {
        throw new ValidationError(
          'A category with subcategories cannot become a subcategory',
        );
      }
    }

    await this.prisma.category.update({
      where: { id },
      data: {
        name: names.en,
        ...(input.icon !== undefined && { icon: input.icon }),
        ...(moved && { parentId, sortOrder: lastPlace(rows, parentId) }),
        catalogEditedAt: new Date(),
        translations: {
          upsert: (['en', 'es'] as const)
            .filter((locale) => nameIn(row, locale) !== names[locale])
            .map((locale) => ({
              where: { categoryId_locale: { categoryId: id, locale } },
              create: {
                locale,
                name: names[locale],
                source: TranslationSource.user,
              },
              update: { name: names[locale], source: TranslationSource.user },
            })),
        },
      },
    });
    return this.list();
  }

  /** Swaps it with the sibling before or after that is offered like it. */
  async move(id: string, direction: CatalogMove): Promise<CatalogCategory[]> {
    const rows = await this.rows();
    const row = find(rows, id);
    const siblings = rows.filter(
      (r) => r.parentId === row.parentId && r.kind === row.kind,
    );
    const from = siblings.indexOf(row);
    const step = direction === CatalogMove.up ? -1 : 1;
    let to = from + step;
    // The panel lists retired ones apart: skip them, or nothing would move.
    while (
      siblings[to] &&
      (siblings[to].retiredAt === null) !== (row.retiredAt === null)
    ) {
      to += step;
    }
    if (!siblings[to]) return this.list();

    // The places they already have, so the other kind keeps its own.
    const places = siblings.map((r, i) => r.sortOrder ?? i + 1);
    for (let i = 1; i < places.length; i += 1) {
      places[i] = Math.max(places[i], places[i - 1] + 1);
    }
    const ordered = [...siblings];
    ordered.splice(from, 1);
    ordered.splice(to, 0, row);
    const now = new Date();
    await this.prisma.$transaction(
      ordered.flatMap((r, i) =>
        r.sortOrder === places[i]
          ? []
          : [
              this.prisma.category.update({
                where: { id: r.id },
                data: { sortOrder: places[i], catalogEditedAt: now },
              }),
            ],
      ),
    );
    return this.list();
  }

  async retire(id: string): Promise<CatalogCategory[]> {
    const rows = await this.rows();
    if (isRequired(find(rows, id), rows)) {
      throw new ValidationError('The app needs this category');
    }
    const now = new Date();
    await this.prisma.category.updateMany({
      where: { ...CATALOG, retiredAt: null, OR: [{ id }, { parentId: id }] },
      data: { retiredAt: now, catalogEditedAt: now },
    });
    return this.list();
  }

  async restore(id: string): Promise<CatalogCategory[]> {
    const row = find(await this.rows(), id);
    await this.prisma.category.updateMany({
      where: {
        ...CATALOG,
        retiredAt: { not: null },
        OR: [
          { id },
          { parentId: id },
          ...(row.parentId ? [{ id: row.parentId }] : []),
        ],
      },
      data: { retiredAt: null, catalogEditedAt: new Date() },
    });
    return this.list();
  }

  private rows(): Promise<CatalogRow[]> {
    return this.prisma.category.findMany({
      where: CATALOG,
      select,
      orderBy: byOrder,
    });
  }
}

function find(rows: CatalogRow[], id: string): CatalogRow {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new NotFoundError('Category not found');
  return row;
}

function nameIn(row: CatalogRow, locale: 'es' | 'en'): string {
  return row.translations.find((t) => t.locale === locale)?.name ?? row.name;
}

/** It, or one of its subcategories, is one the code files things under. */
function isRequired(row: CatalogRow, rows: CatalogRow[]): boolean {
  return [row, ...rows.filter((r) => r.parentId === row.id)].some(
    (r) => r.key !== null && REQUIRED_CATEGORY_KEYS.has(r.key),
  );
}

/** A main category still offered, to put a subcategory under. */
function mainCategory(rows: CatalogRow[], id: string): CatalogRow {
  const parent = find(rows, id);
  if (parent.parentId) {
    throw new ValidationError(
      'Subcategories go under a main category (two levels at most)',
    );
  }
  if (parent.retiredAt) {
    throw new ValidationError('That main category is retired');
  }
  return parent;
}

function lastPlace(rows: CatalogRow[], parentId: string | null): number {
  return (
    Math.max(
      0,
      ...rows
        .filter((r) => r.parentId === parentId)
        .map((r) => r.sortOrder ?? 0),
    ) + 1
  );
}

function namesOf(input: { nameEs: string; nameEn: string }) {
  const names = { es: input.nameEs.trim(), en: input.nameEn.trim() };
  if (!names.es || !names.en) {
    throw new ValidationError('Category name is required');
  }
  return names;
}

/** Unique in the catalog in any language, retired ones too (they can come back). */
function assertNamesFree(
  rows: CatalogRow[],
  names: { es: string; en: string },
  exceptId?: string,
): void {
  const wanted = new Set([names.es.toLowerCase(), names.en.toLowerCase()]);
  const taken = rows.some(
    (r) =>
      r.id !== exceptId &&
      [r.name, ...r.translations.map((t) => t.name)].some((n) =>
        wanted.has(n.toLowerCase()),
      ),
  );
  if (taken) {
    throw new ValidationError('A category with this name already exists');
  }
}
