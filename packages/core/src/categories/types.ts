/** A category as the settings screen gets it from the API. */
export interface SettingsCategory {
  /** The row's version when it was loaded (edits send it: a newer one elsewhere is a conflict). */
  version?: number | null;
  id: string;
  name: string;
  parentId: string | null;
  key: string | null;
  kind: CategoryKind;
  icon: string | null;
  sortOrder: number | null;
  /** Catalog category (shared, read-only). */
  isDefault: boolean;
  /** Left out of the pickers: the user hid it, or an admin retired it. */
  hidden: boolean;
  /** An admin retired it from the catalog. */
  retired?: boolean | null;
  editable: boolean;
  /** Left out of income/expense totals, reports and charts. */
  excludeFromTotals: boolean;
}

export type CategoryKind = 'expense' | 'income';

export const SETTINGS_CATEGORY_FIELDS =
  'id version name parentId key kind icon sortOrder isDefault hidden retired editable excludeFromTotals';

export const CATEGORY_KINDS: ReadonlyArray<CategoryKind> = [
  'expense',
  'income',
];

/** Names longer than this are refused by the API. */
export const CATEGORY_NAME_MAX = 60;
