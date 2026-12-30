import * as React from 'react';
import { FlatList, Keyboard, useWindowDimensions } from 'react-native';
import { Check, type LucideIcon } from 'lucide-react-native';

import {
  openingOffset,
  selectRowHeight,
  selectRowOffsets,
  selectRows,
  type SelectRow,
  type SelectRowOption,
} from '@finnit/core/ui/select-rows';

import { TwPressable, TwView } from '../../lib/tw';
import { cn } from '../../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

export interface SelectOption<T extends string> extends SelectRowOption {
  value: T;
  /** Before the label (e.g. the category's). */
  icon?: LucideIcon;
}

type Row<T extends string> = SelectRow<SelectOption<T>>;

interface SelectListProps<T extends string> {
  options: SelectOption<T>[];
  value: T | null;
  query: string;
  onSelect: (value: T) => void;
  emptyLabel: string;
  /** After the options ("Agregar “texto”"). */
  footer?: React.ReactElement;
  /**
   * The list fills a sheet of fixed height: rows have a known height, so it
   * opens at the chosen option. Otherwise it is as tall as its options and
   * long ones wrap.
   */
  fill: boolean;
}

/** The options of a Select: under their group, or the search's results. */
export function SelectList<T extends string>({
  options,
  value,
  query,
  onSelect,
  emptyLabel,
  footer,
  fill,
}: SelectListProps<T>) {
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const searching = Boolean(query.trim());
  const rows = React.useMemo(
    () => selectRows(options, query),
    [options, query],
  );
  const offsets = React.useMemo(
    () => selectRowOffsets(rows, fontScale),
    [rows, fontScale],
  );
  const list = React.useRef<FlatList<Row<T>>>(null);
  // Placed once per opening; later layouts (the keyboard) leave the scroll alone.
  const placed = React.useRef(false);

  React.useEffect(() => {
    if (searching) list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [searching, query]);

  // Where the list starts rendering, with a guess of its height; the exact
  // place comes with the first layout.
  const [startIndex] = React.useState(() => {
    if (!fill || searching) return 0;
    const offset = openingOffset(rows, offsets, value, windowHeight * 0.6);
    return Math.max(0, offsets.filter((start) => start <= offset).length - 1);
  });

  return (
    <FlatList
      ref={list}
      data={rows}
      keyExtractor={(row) => row.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={fill ? { flex: 1 } : { flexShrink: 1 }}
      contentContainerStyle={{ paddingBottom: 8 }}
      initialNumToRender={fill ? 16 : rows.length}
      {...(fill
        ? {
            initialScrollIndex: startIndex || undefined,
            getItemLayout: (_: unknown, index: number) => ({
              index,
              offset: offsets[index] ?? 0,
              length: (offsets[index + 1] ?? 0) - (offsets[index] ?? 0),
            }),
            onLayout: ({
              nativeEvent,
            }: {
              nativeEvent: { layout: { height: number } };
            }) => {
              if (placed.current || searching) return;
              placed.current = true;
              const offset = openingOffset(
                rows,
                offsets,
                value,
                nativeEvent.layout.height,
              );
              if (offset > 0)
                list.current?.scrollToOffset({ offset, animated: false });
            },
          }
        : null)}
      ListEmptyComponent={
        footer ? undefined : (
          <Text className="py-6 text-center text-sm text-on-surface-variant">
            {emptyLabel}
          </Text>
        )
      }
      ListFooterComponent={footer}
      renderItem={({ item }) => (
        <SelectRowView
          row={item}
          active={item.kind === 'option' && item.option.value === value}
          height={fill ? selectRowHeight(item, fontScale) : undefined}
          onSelect={(chosen) => {
            Keyboard.dismiss();
            onSelect(chosen);
          }}
        />
      )}
    />
  );
}

function SelectRowView<T extends string>({
  row,
  active,
  height,
  onSelect,
}: {
  row: Row<T>;
  active: boolean;
  /** Fixed height, with one line per text; without it the row grows. */
  height: number | undefined;
  onSelect: (value: T) => void;
}) {
  const lines = height === undefined ? undefined : 1;
  if (row.kind === 'heading') {
    return (
      <TwView className="justify-end px-3 pb-1.5 pt-2" style={{ height }}>
        <Text
          accessibilityRole="header"
          weight="medium"
          numberOfLines={lines}
          className="text-xs text-on-surface-variant"
        >
          {row.label}
        </Text>
      </TwView>
    );
  }
  const { option, hint } = row;
  return (
    <TwPressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={() => onSelect(option.value)}
      style={{ height }}
      className={cn(
        'min-h-12 flex-row items-center gap-3 rounded-chip px-3 active:bg-accent',
        active && 'bg-primary-15',
      )}
    >
      {option.icon ? (
        <Icon
          icon={option.icon}
          size={18}
          color={active ? '--brand-ink' : '--on-surface-variant'}
        />
      ) : null}
      <TwView className={cn('min-w-0 flex-1', height === undefined && 'py-2')}>
        <Text
          weight={active ? 'medium' : 'regular'}
          numberOfLines={lines}
          className="text-base"
        >
          {option.label}
        </Text>
        {hint ? (
          <Text
            numberOfLines={lines}
            className="text-xs text-on-surface-variant"
          >
            {hint}
          </Text>
        ) : null}
      </TwView>
      {active ? <Icon icon={Check} size={18} color="--brand-ink" /> : null}
    </TwPressable>
  );
}
