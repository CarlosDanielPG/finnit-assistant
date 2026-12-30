import * as React from 'react';

import { cn } from '../../lib/utils';
import { TwPressable, TwView } from '../../lib/tw';
import { useCalculator } from './calculator-input/use-calculator';
import { Field } from './field';
import { useMoneyFormat } from './money-input';
import { Text } from './text';

interface CalculatorInputProps {
  label?: string;
  error?: string;
  /** Raw value: digits and "." for cents ("1250.50"); "" when empty. */
  value: string;
  onValueChange: (value: string) => void;
  /** Currency of the amount when it isn't the format's (e.g. an account in USD). */
  currency?: string;
  placeholder?: string;
  /** Open the keypad as soon as it shows (like autoFocus). */
  autoOpen?: boolean;
  /** After "Done" closed the keypad with an amount: e.g. go to the next field. */
  onDone?: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * A form's main amount, large: the same calculator keypad as MoneyInput
 * (labels and haptics from `CalculatorProvider`). The value stays raw
 * ("1250.50").
 */
function CalculatorInput({
  label,
  error,
  value,
  onValueChange,
  currency,
  placeholder,
  autoOpen,
  onDone,
  disabled,
  className,
}: CalculatorInputProps) {
  const format = useMoneyFormat(currency);
  const calculator = useCalculator({
    label,
    value,
    onValueChange,
    format,
    disabled,
    autoOpen,
    autoOpenDelay: 350,
    onDone,
  });
  const { open, shown } = calculator;
  const prefix = format.symbolPosition === 'prefix';
  const placeholderText = placeholder ?? calculator.zero;
  const symbol = (
    <Text
      importantForAccessibility="no"
      className="text-title-lg text-on-surface-variant"
    >
      {format.symbol}
    </Text>
  );

  return (
    <Field label={label} error={error}>
      <TwPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: shown || placeholderText }}
        accessibilityHint={error ?? calculator.hint}
        disabled={disabled}
        onPress={calculator.show}
        className={cn(
          'min-h-14 flex-row items-center gap-2 rounded-input border border-input bg-surface px-4',
          open && 'border-ring',
          error && 'border-expense',
          disabled && 'opacity-50',
          className,
        )}
      >
        {prefix ? symbol : null}
        <Text
          weight="bold"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          className={cn(
            'min-w-0 flex-1 text-[22px]',
            shown ? 'text-on-background' : 'text-on-surface-variant-60',
          )}
          style={{ lineHeight: 30, fontVariant: ['tabular-nums'] }}
        >
          {shown || placeholderText}
        </Text>
        {!prefix ? symbol : null}
        <TwView className="rounded-chip bg-track px-2 py-1">
          <Text weight="medium" className="text-xs text-on-surface-variant">
            {format.currency}
          </Text>
        </TwView>
      </TwPressable>
      {calculator.sheet}
    </Field>
  );
}

export { CalculatorInput, type CalculatorInputProps };
