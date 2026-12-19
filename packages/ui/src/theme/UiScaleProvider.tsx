import type { ReactNode } from 'react';
import { UiScaleContext } from './uiScaleContext';
import { useUiScaleState } from './useUiScaleState';

type UiScaleProviderProps = {
  children: ReactNode;
};

export function UiScaleProvider({ children }: UiScaleProviderProps) {
  const value = useUiScaleState();

  return <UiScaleContext.Provider value={value}>{children}</UiScaleContext.Provider>;
}
