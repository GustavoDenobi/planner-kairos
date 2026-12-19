import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { IconMoreHorizontal } from '../icons';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { spacing } from '../theme/tokens';

export type BottomNavBarItem = {
  /** Caminho completo da rota. */
  to: string;
  label: string;
  icon: ReactNode;
};

export type BottomNavBarAction = {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
};

type BottomNavBarProps = {
  items: BottomNavBarItem[];
  /** Itens que ficam dentro do menu "Mais". */
  overflowItems?: BottomNavBarItem[];
  /** Ações (não são rotas) no fim do menu "Mais". */
  overflowActions?: BottomNavBarAction[];
};

const itemClass =
  'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-xs font-medium transition-colors';

/** Barra de navegação inferior das telas estreitas, com menu "Mais" para o que não cabe. */
export function BottomNavBar({
  items,
  overflowItems = [],
  overflowActions = [],
}: BottomNavBarProps) {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const isOverflowActive = overflowItems.some(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  );

  useBodyScrollLock(moreOpen);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  return (
    <>
      {moreOpen ? (
        <div
          className="fixed inset-x-0 top-0 z-20 md:hidden"
          style={{ bottom: spacing.bottomNavOffset }}
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Fechar menu"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="bottom-nav-more"
            role="menu"
            aria-label="Mais opções de navegação"
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-surface p-2 shadow-lg"
            style={{
              paddingLeft: 'max(0.5rem, var(--safe-area-left))',
              paddingRight: 'max(0.5rem, var(--safe-area-right))',
            }}
          >
            <ul className="flex flex-col">
              {overflowItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    role="menuitem"
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      [
                        'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors',
                        isActive ? 'bg-bg text-primary' : 'text-text hover:bg-bg',
                      ].join(' ')
                    }
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
              {overflowActions.map((action, index) => (
                <li
                  key={action.id}
                  className={index === 0 ? 'mt-1 border-t border-border pt-1' : undefined}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      action.onSelect();
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium text-text transition-colors hover:bg-bg"
                  >
                    {action.icon}
                    <span>{action.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <nav
        data-app-bottom-nav
        className="fixed inset-x-0 z-30 flex border-t border-border bg-surface md:hidden"
        style={{
          bottom: 0,
          height: spacing.bottomNavOffset,
          paddingBottom: 'var(--safe-area-bottom)',
          paddingLeft: 'var(--safe-area-left)',
          paddingRight: 'var(--safe-area-right)',
        }}
      >
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              [itemClass, isActive && !moreOpen ? 'text-primary' : 'text-muted'].join(' ')
            }
          >
            {item.icon}
            <span className="max-w-full truncate">{item.label}</span>
          </NavLink>
        ))}
        {overflowItems.length > 0 || overflowActions.length > 0 ? (
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            aria-controls="bottom-nav-more"
            onClick={() => setMoreOpen((open) => !open)}
            className={[
              itemClass,
              moreOpen || isOverflowActive ? 'text-primary' : 'text-muted',
            ].join(' ')}
          >
            <IconMoreHorizontal className="h-5 w-5 shrink-0" />
            <span className="max-w-full truncate">Mais</span>
          </button>
        ) : null}
      </nav>
    </>
  );
}
