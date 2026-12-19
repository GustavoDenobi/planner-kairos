// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SideNav } from './SideNav';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('SideNav', () => {
  it('recolhe para ícones, avisa os encaixes e lembra a escolha', () => {
    const ui = (
      <MemoryRouter initialEntries={['/repertorio']}>
        <SideNav
          items={[{ to: '/repertorio', label: 'Repertório', icon: null }]}
          header={(collapsed) => <p>{collapsed ? 'topo curto' : 'topo largo'}</p>}
        />
      </MemoryRouter>
    );
    const { unmount } = render(ui);
    expect(screen.getByText('topo largo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher menu' }));
    expect(screen.getByText('topo curto')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Repertório' }).textContent).toBe('');

    unmount();
    render(ui);
    expect(screen.getByRole('button', { name: 'Expandir menu' })).toBeTruthy();
  });
});
