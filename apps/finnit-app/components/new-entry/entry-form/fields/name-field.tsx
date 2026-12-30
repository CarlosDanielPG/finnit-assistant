import * as React from 'react';
import { Keyboard } from 'react-native';
import { useTranslations } from 'use-intl';
import { History } from 'lucide-react-native';

import { matchingNames } from '@finnit/core/new-entry/entry-names';
import type { EntryDraft } from '@finnit/core/new-entry/form';
import { TwPressable, TwView } from '@finnit/ui-native/lib/tw';
import { Icon } from '@finnit/ui-native/components/ui/icon';
import { Input } from '@finnit/ui-native/components/ui/input';
import { Text } from '@finnit/ui-native/components/ui/text';

import { useUsedNames } from '../use-used-names';

/**
 * The name of the expense or income. While typing it offers the names the
 * user already used; picking one writes it, and the form fills the rest
 * from it as if it had been typed.
 */
export function NameField({
  type,
  value,
  onChange,
  onSubmit,
  className,
  ref,
}: {
  type: EntryDraft['type'];
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  className?: string;
  ref?: React.ComponentProps<typeof Input>['ref'];
}) {
  const t = useTranslations('newEntry');
  const names = useUsedNames(type);
  const [focused, setFocused] = React.useState(false);
  const offered = focused ? matchingNames(names, value) : [];
  const isExpense = type === 'expense';
  return (
    <TwView className="gap-1">
      <Input
        label={
          isExpense ? t('fields.merchantExpense') : t('fields.merchantIncome')
        }
        placeholder={
          isExpense
            ? t('fields.merchantExpensePlaceholder')
            : t('fields.merchantIncomePlaceholder')
        }
        value={value}
        onChangeText={onChange}
        maxLength={120}
        autoCorrect={false}
        className={className}
        ref={ref}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {offered.length > 0 ? (
        <TwView
          accessibilityLabel={t('fields.usedNames')}
          className="overflow-hidden rounded-input border border-input bg-surface"
        >
          {offered.map((name) => (
            <TwPressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityHint={t('fields.usedNameHint')}
              onPress={() => {
                onChange(name);
                Keyboard.dismiss();
              }}
              className="min-h-11 flex-row items-center gap-3 px-4 active:bg-accent"
            >
              <Icon icon={History} size={16} color="--on-surface-variant" />
              <Text numberOfLines={1} className="min-w-0 flex-1 text-sm">
                {name}
              </Text>
            </TwPressable>
          ))}
        </TwView>
      ) : null}
    </TwView>
  );
}
