import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LegalAcceptanceGuard } from './LegalAcceptanceGuard';

const { getPending, identity } = vi.hoisted(() => {
  const getPending = vi.fn();
  return { getPending, identity: { getPendingLegalAcceptances: getPending } };
});

vi.mock('@/ui/app/AppServicesContext', () => ({ useIdentity: () => identity }));
vi.mock('@/ui/app/auth/AuthProvider', () => ({ useAuth: () => ({ userId: 'user-1' }) }));

let onLine = true;

function setOnline(value: boolean) {
  onLine = value;
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}

function renderGuard() {
  render(
    <MemoryRouter initialEntries={['/kairos']}>
      <Routes>
        <Route path="/reaceitar-termos" element={<p>termos</p>} />
        <Route
          path="/:orgSlug"
          element={
            <LegalAcceptanceGuard>
              <p>app</p>
            </LegalAcceptanceGuard>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LegalAcceptanceGuard', () => {
  beforeEach(() => {
    onLine = true;
    localStorage.clear();
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
    getPending.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('abre sem internet e checa quando a conexão volta', async () => {
    onLine = false;
    getPending.mockResolvedValue([{}]);
    renderGuard();
    expect(await screen.findByText('app')).toBeTruthy();
    expect(getPending).not.toHaveBeenCalled();

    act(() => setOnline(true));
    expect(await screen.findByText('termos')).toBeTruthy();
  });

  it('não trava quando a consulta falha', async () => {
    getPending.mockRejectedValue(new Error('Failed to fetch'));
    renderGuard();
    expect(await screen.findByText('app')).toBeTruthy();
  });

  it('libera o app quando a consulta não responde', async () => {
    vi.useFakeTimers();
    getPending.mockReturnValue(new Promise(() => {}));
    renderGuard();
    expect(screen.queryByText('app')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByText('app')).toBeTruthy();
  });

  it('continua exigindo o aceite pendente com internet', async () => {
    getPending.mockResolvedValue([{}]);
    renderGuard();
    expect(await screen.findByText('termos')).toBeTruthy();
  });

  it('quem estava em dia entra sem esperar, e uma pendência nova ainda leva ao aceite', async () => {
    getPending.mockResolvedValue([]);
    renderGuard();
    expect(await screen.findByText('app')).toBeTruthy();
    cleanup();

    let answer: (pending: unknown[]) => void = () => {};
    getPending.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderGuard();
    expect(screen.getByText('app')).toBeTruthy();
    await act(async () => answer([{}]));
    expect(screen.getByText('termos')).toBeTruthy();
    cleanup();

    // Com pendência registrada, a próxima abertura volta a esperar a checagem.
    getPending.mockReturnValue(new Promise(() => {}));
    renderGuard();
    expect(screen.queryByText('app')).toBeNull();
  });
});
