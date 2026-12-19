// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BottomNavBar } from './BottomNavBar';

afterEach(cleanup);

const items = [{ to: '/app/repertorio', label: 'Repertório', icon: null }];

function renderBar(props: Partial<Parameters<typeof BottomNavBar>[0]> = {}, path = '/app') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNavBar items={items} {...props} />
    </MemoryRouter>,
  );
}

describe('BottomNavBar', () => {
  it('não mostra "Mais" quando tudo cabe na barra', () => {
    renderBar();
    expect(screen.getByRole('link', { name: 'Repertório' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mais' })).toBeNull();
  });

  it('abre o menu com os itens que sobram e destaca "Mais" na rota deles', () => {
    renderBar(
      { overflowItems: [{ to: '/app/conta', label: 'Conta', icon: null }] },
      '/app/conta/senha',
    );
    const more = screen.getByRole('button', { name: 'Mais' });
    expect(more.className).toContain('text-primary');
    fireEvent.click(more);
    expect(screen.getByRole('menuitem', { name: 'Conta' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('executa a ação e fecha o menu', () => {
    const onSelect = vi.fn();
    renderBar({ overflowActions: [{ id: 'a', label: 'Instalar', icon: null, onSelect }] });
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Instalar' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
