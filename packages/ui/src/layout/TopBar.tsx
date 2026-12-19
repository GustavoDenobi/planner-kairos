import type { ReactNode } from 'react';
import { spacing } from '../theme/tokens';

/** Barra do topo nas telas estreitas (a partir de `md` a barra lateral assume). */
export function TopBar({ children }: { children: ReactNode }) {
  return (
    <header
      className="fixed inset-x-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 md:hidden"
      style={{
        top: 'var(--vv-offset-top)',
        height: spacing.headerOffset,
        paddingTop: 'var(--safe-area-top)',
        paddingLeft: 'max(1rem, var(--safe-area-left))',
        paddingRight: 'max(1rem, var(--safe-area-right))',
      }}
    >
      {children}
    </header>
  );
}
