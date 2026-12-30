import * as React from 'react';

import {
  DEFAULT_MONEY_COUNTRY,
  moneyFormat,
  type MoneyCountry,
  type MoneyFormat,
} from '@finnit/core/format/money-format';

import { cn } from '../../lib/utils';
import { TwPressable } from '../../lib/tw';
import { useCalculator } from './calculator-input/use-calculator';
import { Field, fieldBoxClass } from './field';
import { Text } from './text';

const MoneyFormatContext = React.createContext<MoneyFormat>(
  moneyFormat(DEFAULT_MONEY_COUNTRY),
);

/** The money format of everything inside (Mexico when there's none). */
function MoneyFormatProvider({
  country = DEFAULT_MONEY_COUNTRY,
  format,
  children,
}: {
  country?: MoneyCountry;
  format?: MoneyFormat;
  children: React.ReactNode;
}) {
  const value = React.useMemo(() => format ?? moneyFormat(country), [country, format]);
  return <MoneyFormatContext.Provider value={value}>{children}</MoneyFormatContext.Provider>;
}

/** The format in use, with the currency overridden when given. */
function useMoneyFormat(currency?: string): MoneyFormat {
  const format = React.useContext(MoneyFormatContext);
  return React.useMemo(() => moneyFormat(format, currency), [format, currency]);
}

interface MoneyInputProps {
  label?: string;
  error?: string;
  /** Raw value: digits and "." for cents ("1250000.5"); "" when empty. */
  value: string;
  onValueChange: (value: string) => void;
  /** Currency of the amount when it isn't the format's (e.g. an account in USD). */
  currency?: string;
  format?: MoneyCountry | MoneyFormat;
  /** Show the currency code at the end (default true). */
  showCurrency?: boolean;
  placeholder?: string;
  disabled?: boolean;
  /** Open the keypad when the field shows. */
  autoFocus?: boolean;
  className?: string;
}

/**
 * An amount of money, in the country's format ("$ 1'250,000.50 MXN"), typed
 * on the calculator keypad (+ − × ÷ =) instead of the system keyboard; the
 * value stays raw ("1250000.50"). Its labels and haptics come from
 * `CalculatorProvider`. A form's main amount can be larger: CalculatorInput.
 */
function MoneyInput({
  label,
  error,
  value,
  onValueChange,
  currency,
  format: formatProp,
  showCurrency = true,
  placeholder,
  disabled,
  autoFocus,
  className,
}: MoneyInputProps) {
  const contextFormat = useMoneyFormat(currency);
  const format = formatProp ? moneyFormat(formatProp, currency) : contextFormat;
  const calculator = useCalculator({
    label,
    value,
    onValueChange,
    format,
    disabled,
    autoOpen: autoFocus,
  });
  const { open, shown } = calculator;
  const prefix = format.symbolPosition === 'prefix';
  const symbol = (
    <Text className="text-body-md text-on-surface-variant" importantForAccessibility="no">
      {format.symbol}
    </Text>
  );

  return (
    <Field label={label} error={error}>
      <TwPressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${shown || placeholder || calculator.zero} ${format.currency}` }}
        accessibilityHint={error ?? calculator.hint}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        onPress={calculator.show}
        className={cn(
          fieldBoxClass({ focused: open, error, disabled }),
          'flex-row items-center gap-2 px-4',
          className,
        )}
      >
        {prefix ? symbol : null}
        <Text
          numberOfLines={1}
          className={cn('min-w-0 flex-1 text-base', shown ? 'text-on-background' : 'text-on-surface-variant')}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {shown || (placeholder ?? calculator.zero)}
        </Text>
        {!prefix ? symbol : null}
        {showCurrency ? (
          <Text weight="medium" className="text-xs text-on-surface-variant" importantForAccessibility="no">
            {format.currency}
          </Text>
        ) : null}
      </TwPressable>
      {calculator.sheet}
    </Field>
  );
}

export { MoneyFormatProvider, MoneyInput, useMoneyFormat, type MoneyInputProps };
