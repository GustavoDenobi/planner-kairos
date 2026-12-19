import { createContext } from 'react';
import type { ThemeContextValue } from './useThemeState';

export const ThemeContext = createContext<ThemeContextValue | null>(null);
