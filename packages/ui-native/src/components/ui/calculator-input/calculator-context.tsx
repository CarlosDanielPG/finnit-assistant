import * as React from 'react';

import { DEFAULT_LABELS, type CalculatorLabels } from './calculator-text';

interface CalculatorSettings {
  labels: CalculatorLabels;
  /** On every key: e.g. a light haptic. */
  onKeyPress?: () => void;
}

const CalculatorContext = React.createContext<CalculatorSettings>({
  labels: DEFAULT_LABELS,
});

/** The labels and key feedback of every amount field inside (English and none without it). */
export function CalculatorProvider({
  labels,
  onKeyPress,
  children,
}: {
  labels?: Partial<CalculatorLabels>;
  onKeyPress?: () => void;
  children: React.ReactNode;
}) {
  const value = React.useMemo(
    () => ({ labels: { ...DEFAULT_LABELS, ...labels }, onKeyPress }),
    [labels, onKeyPress],
  );
  return (
    <CalculatorContext.Provider value={value}>
      {children}
    </CalculatorContext.Provider>
  );
}

export const useCalculatorSettings = () => React.useContext(CalculatorContext);
