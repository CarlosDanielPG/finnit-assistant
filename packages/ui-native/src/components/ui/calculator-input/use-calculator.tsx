import * as React from 'react';
import { Keyboard } from 'react-native';

import {
  evaluateCalc,
  expressionFromAmount,
  pressCalcKey,
  type CalcKey,
} from '@finnit/core/finance/calculator';
import {
  completeMoneyValue,
  formatMoneyText,
  normalizeMoneyValue,
  type MoneyFormat,
} from '@finnit/core/format/money-format';

import { useCalculatorSettings } from './calculator-context';
import { CalculatorSheet } from './calculator-sheet';
import { committedValue, expressionText } from './calculator-text';

/** A modal can't show while the sheet it is in still slides up. */
const AUTO_OPEN_DELAY_MS = 600;

/**
 * The calculator keypad behind the amount fields (`MoneyInput`,
 * `CalculatorInput`): what the field shows, `show` to open the keypad, and
 * `sheet` to draw next to the field. "Done" (or a tap outside) keeps the
 * result; an operation without one, or nothing typed, leaves the amount as
 * it was.
 */
export function useCalculator({
  label,
  value,
  onValueChange,
  format,
  disabled,
  autoOpen,
  autoOpenDelay = AUTO_OPEN_DELAY_MS,
  onDone,
}: {
  /** What the amount is, above the operation. */
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  format: MoneyFormat;
  disabled?: boolean;
  autoOpen?: boolean;
  autoOpenDelay?: number;
  onDone?: () => void;
}) {
  const { labels, onKeyPress } = useCalculatorSettings();
  const [open, setOpen] = React.useState(false);
  const [expression, setExpression] = React.useState('');
  const initialRef = React.useRef('');
  const doneRef = React.useRef(false);

  function show() {
    if (disabled) return;
    // Another field's keyboard would stay over the keypad.
    Keyboard.dismiss();
    initialRef.current = expressionFromAmount(
      normalizeMoneyValue(value, format.decimals),
    );
    setExpression(initialRef.current);
    setOpen(true);
  }

  // Opens once, after the screen has settled.
  const showRef = React.useRef(show);
  React.useEffect(() => {
    showRef.current = show;
  });
  const autoOpened = React.useRef(false);
  React.useEffect(() => {
    if (!autoOpen || autoOpened.current) return;
    const timer = setTimeout(() => {
      autoOpened.current = true;
      showRef.current();
    }, autoOpenDelay);
    return () => clearTimeout(timer);
  }, [autoOpen, autoOpenDelay]);

  const result = evaluateCalc(expression);
  const invalid = expression !== '' && result === null;

  function close(done: boolean) {
    if (expression !== initialRef.current) {
      if (expression === '') onValueChange('');
      else if (result !== null) onValueChange(committedValue(result, format));
    }
    doneRef.current = done && expression !== '' && result !== null;
    setOpen(false);
  }

  function press(key: CalcKey) {
    onKeyPress?.();
    setExpression((current) => pressCalcKey(current, key));
  }

  return {
    open,
    show,
    /** Hint of the field: what a tap does. */
    hint: labels.open,
    /** The operation while typing, else the amount; "" when empty. */
    shown: open
      ? expressionText(expression, format)
      : formatMoneyText(normalizeMoneyValue(value, format.decimals), format),
    /** "0.00" */
    zero: formatMoneyText(completeMoneyValue('0', format.decimals), format),
    sheet: (
      <CalculatorSheet
        open={open}
        title={label}
        expression={expression}
        result={result}
        invalid={invalid}
        format={format}
        labels={labels}
        onKey={press}
        onDone={() => {
          onKeyPress?.();
          if (!invalid) close(true);
        }}
        onClose={() => close(false)}
        onDismiss={() => {
          if (doneRef.current) onDone?.();
          doneRef.current = false;
        }}
      />
    ),
  };
}
