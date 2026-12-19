import { createContext } from 'react';
import type { UiScaleContextValue } from './useUiScaleState';

export const UiScaleContext = createContext<UiScaleContextValue | null>(null);
