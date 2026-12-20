import { useState, type CSSProperties, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { IconChevronLeft, IconChevronRight } from '../icons';
import { spacing } from '../theme/tokens';
import type { BottomNavBarItem } from './BottomNavBar';
import { useSidebarCollapsed } from './useSidebarCollapsed';

type SideNavProps = {
  items: BottomNavBarItem[];
  header: (collapsed: boolean) => ReactNode;
  /** Logo depois dos itens (ex.: sino de avisos). */
  afterItems?: (collapsed: boolean) => ReactNode;
  footer?: (collapsed: boolean) => ReactNode;
};

/** Índice para escalonar a animação de entrada dos itens (CSS --sidebar-i). */
function sidebarIndexStyle(index: number): CSSProperties {
  return { '--sidebar-i': index } as CSSProperties;
}

export const sideNavIconButtonClass =
  'flex h-10 w-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-bg hover:text-text';

/** Barra de navegação lateral das telas largas, que recolhe para só ícones. */
export function SideNav(props: SideNavProps) {
  const { collapsed, toggle } = useSidebarCollapsed();
  // Animações do conteúdo só depois que o usuário alterna (não ao carregar a página).
  const [animate, setAnimate] = useState(false);

  function handleToggle() {
    setAnimate(true);
    toggle();
  }

  return (
    <aside
      className={[
        'app-sidebar relative z-30 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface md:flex',
        // Expandida: recorta o conteúdo (largura fixa) enquanto a barra cresce.
        // Recolhida: sem recorte, para os pop-ups saírem pela lateral.
        collapsed ? '' : 'overflow-hidden',
      ].join(' ')}
      data-animate={animate ? '' : undefined}
      style={{
        width: collapsed ? spacing.sidebarCollapsedWidth : spacing.sidebarWidth,
        // No tablet, as barras do sistema ficam por cima do app.
        paddingTop: 'var(--safe-area-top)',
        paddingBottom: 'var(--safe-area-bottom)',
      }}
    >
      {collapsed ? (
        <CollapsedSideNav {...props} onExpand={handleToggle} />
      ) : (
        <ExpandedSideNav {...props} onCollapse={handleToggle} />
      )}
    </aside>
  );
}

function ExpandedSideNav({
  items,
  header,
  afterItems,
  footer,
  onCollapse,
}: SideNavProps & { onCollapse: () => void }) {
  return (
    <div
      className="app-sidebar-fade flex h-full shrink-0 flex-col"
      style={{ width: spacing.sidebarWidth }}
    >
      <div className="border-b border-border px-4 py-4">{header(false)}</div>

      <nav className="flex flex-1 flex-col gap-1 p-3">
        {items.map((item, index) => (
          <NavLink
            key={item.to}
            to={item.to}
            style={sidebarIndexStyle(index)}
            className={({ isActive }) =>
              [
                'app-sidebar-slide flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted hover:bg-bg hover:text-text',
              ].join(' ')
            }
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
        {afterItems?.(false)}
        <button
          type="button"
          onClick={onCollapse}
          style={sidebarIndexStyle(items.length)}
          className="app-sidebar-slide mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-bg hover:text-text"
        >
          <IconChevronLeft className="h-5 w-5 shrink-0" />
          <span>Recolher menu</span>
        </button>
      </nav>

      {footer ? <div className="border-t border-border p-3">{footer(false)}</div> : null}
    </div>
  );
}

function CollapsedSideNav({
  items,
  header,
  afterItems,
  footer,
  onExpand,
}: SideNavProps & { onExpand: () => void }) {
  return (
    <div className="flex h-full flex-col items-center py-3">
      <div className="app-sidebar-pop">{header(true)}</div>

      <div className="app-sidebar-fade my-3 h-px w-8 bg-border" aria-hidden />

      <nav className="flex flex-1 flex-col items-center gap-1" aria-label="Navegação principal">
        {items.map((item, index) => (
          <NavLink
            key={item.to}
            to={item.to}
            title={item.label}
            aria-label={item.label}
            style={sidebarIndexStyle(index + 1)}
            className={({ isActive }) =>
              [
                'app-sidebar-pop flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted hover:bg-bg hover:text-text',
              ].join(' ')
            }
          >
            {item.icon}
          </NavLink>
        ))}
        {afterItems?.(true)}
        <button
          type="button"
          onClick={onExpand}
          style={sidebarIndexStyle(items.length + 1)}
          className={`app-sidebar-pop mt-auto ${sideNavIconButtonClass}`}
          title="Expandir menu"
          aria-label="Expandir menu"
        >
          <IconChevronRight className="h-5 w-5" />
        </button>
      </nav>

      {footer ? (
        <>
          <div className="app-sidebar-fade my-3 h-px w-8 bg-border" aria-hidden />
          <div
            className="app-sidebar-pop flex flex-col items-center gap-2"
            style={sidebarIndexStyle(items.length + 2)}
          >
            {footer(true)}
          </div>
        </>
      ) : null}
    </div>
  );
}
