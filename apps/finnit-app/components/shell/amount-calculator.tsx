import * as React from 'react';
import * as Haptics from 'expo-haptics';
import { useTranslations } from 'use-intl';

import { CalculatorProvider } from '@finnit/ui-native/components/ui/calculator-input/calculator-context';

const tick = () => void Haptics.selectionAsync();

/** Every amount field's calculator, in the user's language and with a haptic per key. */
export function AmountCalculator({ children }: { children: React.ReactNode }) {
  const t = useTranslations('newEntry.calculator');
  const labels = React.useMemo(
    () => ({
      open: t('open'),
      done: t('done'),
      clear: t('clear'),
      backspace: t('backspace'),
      plus: t('plus'),
      minus: t('minus'),
      times: t('times'),
      divide: t('divide'),
      equals: t('equals'),
      decimal: t('decimal'),
      invalid: t('invalid'),
    }),
    [t],
  );
  return (
    <CalculatorProvider labels={labels} onKeyPress={tick}>
      {children}
    </CalculatorProvider>
  );
}
