import {
  categoryIconKey,
  indexCategories,
  type CategoryNode,
} from '@finnit/core/finance/categories';
import type { PickerOption } from '@finnit/core/new-entry/options';
import { CATEGORY_ICONS } from '@finnit/ui-native/lib/category-icons';
import type { SelectOption } from '@finnit/ui-native/components/ui/select';

/** Category options for a Select: under their parent, each with its icon. */
export function toCategoryItems(
  options: readonly PickerOption[],
  categories: readonly CategoryNode[],
): SelectOption<string>[] {
  const index = indexCategories(categories);
  return options.map((option) => ({
    ...option,
    icon: CATEGORY_ICONS[categoryIconKey(index, option.value)],
  }));
}
