import {
  CATEGORY_NAME_MAX,
  type CategoryKind,
} from '@finnit/core/categories/types';
import {
  categoryIconKey,
  indexCategories,
  type IconKey,
} from '@finnit/core/finance/categories';

/** Admin panel, Configuración global → Categorías: GraphQL documents, types and view. */

export interface CatalogCategory {
  id: string;
  nameEs: string;
  nameEn: string;
  parentId: string | null;
  kind: CategoryKind;
  icon: string | null;
  /** No longer offered to anyone; what already uses it keeps it. */
  retired: boolean;
  /** The app files things under it: it can't be retired. */
  required: boolean;
  /** Every user's movements with it. */
  transactionCount: number;
}

const FIELDS =
  'id nameEs nameEn parentId kind icon retired required transactionCount';

export const CATALOG_CATEGORIES_QUERY = `query CatalogCategories { catalogCategories { ${FIELDS} } }`;

// Every change answers the whole catalog, as `catalog`.
export const CREATE_CATALOG_CATEGORY_MUTATION = `mutation CreateCatalogCategory($input: CreateCatalogCategoryInput!) {
  catalog: createCatalogCategory(input: $input) { ${FIELDS} }
}`;
export const UPDATE_CATALOG_CATEGORY_MUTATION = `mutation UpdateCatalogCategory($id: ID!, $input: UpdateCatalogCategoryInput!) {
  catalog: updateCatalogCategory(id: $id, input: $input) { ${FIELDS} }
}`;
export const MOVE_CATALOG_CATEGORY_MUTATION = `mutation MoveCatalogCategory($id: ID!, $direction: CatalogMove!) {
  catalog: moveCatalogCategory(id: $id, direction: $direction) { ${FIELDS} }
}`;
export const RETIRE_CATALOG_CATEGORY_MUTATION = `mutation RetireCatalogCategory($id: ID!) {
  catalog: retireCatalogCategory(id: $id) { ${FIELDS} }
}`;
export const RESTORE_CATALOG_CATEGORY_MUTATION = `mutation RestoreCatalogCategory($id: ID!) {
  catalog: restoreCatalogCategory(id: $id) { ${FIELDS} }
}`;

export interface CatalogResult {
  catalog: CatalogCategory[];
}

export interface CatalogRow extends CatalogCategory {
  /** In the admin's language. */
  name: string;
  /** The name in the other one. */
  otherName: string;
  iconKey: IconKey;
  /** First and last among the siblings it can swap places with. */
  isFirst: boolean;
  isLast: boolean;
}

export interface CatalogGroup extends CatalogRow {
  children: CatalogRow[];
}

/**
 * The main categories of a kind with their subcategories, in the catalog's
 * order, the retired ones last (and only when asked for).
 */
export function catalogTree(
  catalog: ReadonlyArray<CatalogCategory>,
  kind: CategoryKind,
  locale: string,
  showRetired: boolean,
): CatalogGroup[] {
  const nameOf = (c: CatalogCategory) =>
    locale === 'en' ? c.nameEn : c.nameEs;
  const index = indexCategories(
    catalog.map((c) => ({ ...c, key: null, name: c.nameEs })),
  );
  const level = (parentId: string | null): CatalogRow[] => {
    const siblings = catalog.filter(
      (c) => c.kind === kind && c.parentId === parentId,
    );
    return [false, true].flatMap((retired) => {
      if (retired && !showRetired) return [];
      const list = siblings.filter((c) => c.retired === retired);
      return list.map((c, i) => ({
        ...c,
        name: nameOf(c),
        otherName: locale === 'en' ? c.nameEs : c.nameEn,
        iconKey: categoryIconKey(index, c.id),
        isFirst: i === 0,
        isLast: i === list.length - 1,
      }));
    });
  };
  return level(null).map((root) => ({ ...root, children: level(root.id) }));
}

/** Movements of a category and the subcategories that retire with it. */
export function movementsRetiredWith(
  catalog: ReadonlyArray<CatalogCategory>,
  id: string,
): number {
  return catalog
    .filter((c) => c.id === id || (c.parentId === id && !c.retired))
    .reduce((sum, c) => sum + c.transactionCount, 0);
}

/** The main categories one of this kind can go under. */
export function catalogParents(
  catalog: ReadonlyArray<CatalogCategory>,
  kind: CategoryKind,
  exceptId?: string,
): CatalogCategory[] {
  return catalog.filter(
    (c) => !c.parentId && !c.retired && c.kind === kind && c.id !== exceptId,
  );
}

export interface CatalogForm {
  nameEs: string;
  nameEn: string;
  kind: CategoryKind;
  /** Empty: a main category. */
  parentId: string;
  /** Empty: picked by name. */
  icon: string;
}

export function initialCatalogForm(
  category: CatalogCategory | null,
  defaults?: Partial<CatalogForm>,
): CatalogForm {
  return {
    nameEs: category?.nameEs ?? '',
    nameEn: category?.nameEn ?? '',
    kind: category?.kind ?? 'expense',
    parentId: category?.parentId ?? '',
    icon: category?.icon ?? '',
    ...defaults,
  };
}

export type CatalogNameError = 'nameRequired' | 'nameTooLong';

export function catalogNameError(name: string): CatalogNameError | null {
  const length = name.trim().length;
  if (length === 0) return 'nameRequired';
  return length > CATEGORY_NAME_MAX ? 'nameTooLong' : null;
}

/** The API input; the kind only goes with a new main category. */
export function catalogInput(form: CatalogForm, isNew: boolean) {
  return {
    nameEs: form.nameEs.trim(),
    nameEn: form.nameEn.trim(),
    parentId: form.parentId || null,
    icon: form.icon || null,
    ...(isNew && !form.parentId ? { kind: form.kind } : {}),
  };
}
