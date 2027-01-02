import * as React from 'react';
import { useWindowDimensions } from 'react-native';
import { ChevronDown, Search } from 'lucide-react-native';

import { normalizeSearch } from '@finnit/core/text/option-search';
import { selectRowOffsets, selectRows } from '@finnit/core/ui/select-rows';

import { cn } from '../../lib/utils';
import { TwPressable } from '../../lib/tw';
import { Field, fieldBoxClass } from './field';
import { Icon } from './icon';
import { Input } from './input';
import { SelectList, type SelectOption } from './select-list';
import { Sheet } from './sheet';
import { Text } from './text';

interface SelectProps<T extends string> {
  options: SelectOption<T>[];
  value: T | null;
  onValueChange: (value: T) => void;
  label?: string;
  error?: string;
  placeholder?: string;
  /** Title of the options sheet (defaults to the label). */
  title?: string;
  /** Shows a search box (long lists: categories, accounts). */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyLabel?: string;
  closeLabel?: string;
  disabled?: boolean;
  className?: string;
  /** "Add “text”" at the end of the search results (the web's Combobox onCreate). */
  onCreate?: (text: string) => void;
  createLabel?: (text: string) => string;
}

/**
 * The web's Select (and Combobox with `searchable`/`onCreate`): a field
 * that opens a sheet with the options, at the chosen one. Options take a
 * `group` (its heading), `keywords` and an `icon`; the search is the web's
 * (`rankOptions`). With a search box, or with more options than fit, the
 * sheet has a fixed height, so it doesn't jump while the results change.
 */
function Select<T extends string>({
  options,
  value,
  onValueChange,
  label,
  error,
  placeholder = '',
  title,
  searchable,
  searchPlaceholder,
  emptyLabel = '—',
  closeLabel,
  disabled,
  className,
  onCreate,
  createLabel,
}: SelectProps<T>) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const selected = options.find((o) => o.value === value);
  const needle = normalizeSearch(query);
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const fill = React.useMemo(
    () => Boolean(searchable) || selectRowOffsets(selectRows(options, ''), fontScale).at(-1)! > windowHeight * 0.65,
    [searchable, options, fontScale, windowHeight],
  );
  const canCreate = Boolean(onCreate && query.trim() && !options.some((o) => normalizeSearch(o.label) === needle));

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <Field label={label} error={error}>
      <TwPressable
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${selected?.label ?? placeholder}` : selected?.label}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        className={cn(
          fieldBoxClass({ focused: open, error, disabled }),
          'min-h-12 flex-row items-center gap-2 px-4',
          className,
        )}
      >
        <Text numberOfLines={1} className={cn('flex-1 text-base', selected ? 'text-on-background' : 'text-on-surface-variant')}>
          {selected?.label ?? placeholder}
        </Text>
        <Icon icon={ChevronDown} size={18} color="--on-surface-variant" />
      </TwPressable>
      <Sheet open={open} onOpenChange={(next) => (next ? setOpen(true) : close())} title={title ?? label} closeLabel={closeLabel} fixedHeight={fill}>
        {searchable ? (
          <Input
            icon={Search}
            value={query}
            onChangeText={setQuery}
            placeholder={searchPlaceholder}
            autoCorrect={false}
            className="mb-2"
          />
        ) : null}
        <SelectList
          // The search's results are another list: leaving it goes back to the chosen option.
          key={needle ? 'results' : 'all'}
          options={options}
          value={value}
          query={query}
          fill={fill}
          emptyLabel={emptyLabel}
          onSelect={(chosen) => {
            onValueChange(chosen);
            close();
          }}
          footer={
            canCreate ? (
              <TwPressable
                accessibilityRole="button"
                onPress={() => {
                  onCreate!(query.trim());
                  close();
                }}
                className="min-h-12 justify-center rounded-chip px-3 active:bg-accent"
              >
                <Text weight="medium" className="text-base text-brand-ink">
                  {createLabel ? createLabel(query.trim()) : `+ ${query.trim()}`}
                </Text>
              </TwPressable>
            ) : undefined
          }
        />
      </Sheet>
    </Field>
  );
}

export { Select, type SelectOption, type SelectProps };
