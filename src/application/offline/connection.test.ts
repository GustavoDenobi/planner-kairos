import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Connection = typeof import('./connection');

describe('connection', () => {
  let connection: Connection;
  let onLine = true;
  let reachable = true;
  const ping = vi.fn(async () => reachable);

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    onLine = true;
    reachable = true;
    ping.mockReset().mockImplementation(async () => reachable);
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine);
    connection = await import('./connection');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const flush = () => vi.advanceTimersByTimeAsync(0);

  it('segue o navegador enquanto o monitor não começa', () => {
    expect(connection.getConnectionStatus()).toBe('online');
    onLine = false;
    expect(connection.getConnectionStatus()).toBe('offline');
  });

  it('começa conectando e fica online quando o servidor responde', async () => {
    connection.startConnectionMonitor(ping);
    expect(connection.getConnectionStatus()).toBe('connecting');
    await flush();
    expect(connection.getConnectionStatus()).toBe('online');
    expect(connection.getLastServerContact()).not.toBeNull();
  });

  it('com rede mas sem servidor, fica offline e tenta de novo sozinho', async () => {
    reachable = false;
    connection.startConnectionMonitor(ping);
    await flush();
    expect(connection.getConnectionStatus()).toBe('offline');

    reachable = true;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connection.getConnectionStatus()).toBe('online');
    await vi.advanceTimersByTimeAsync(300_000);
    expect(ping).toHaveBeenCalledTimes(2);
  });

  it('uma falha isolada não derruba a conexão; a falha confirmada pelo ping, sim', async () => {
    connection.startConnectionMonitor(ping);
    await flush();
    connection.reportServerSilence();
    await flush();
    expect(connection.getConnectionStatus()).toBe('online');

    reachable = false;
    connection.reportServerSilence();
    await flush();
    expect(connection.getConnectionStatus()).toBe('offline');
  });

  it('ignora o ping perdido se outra chamada foi respondida no meio', async () => {
    connection.startConnectionMonitor(ping);
    await flush();
    let fail: (value: boolean) => void = () => {};
    ping.mockImplementationOnce(() => new Promise((resolve) => (fail = resolve)));
    connection.reportServerSilence();
    await vi.advanceTimersByTimeAsync(1_000);
    connection.reportServerResponse();
    fail(false);
    await flush();
    expect(connection.getConnectionStatus()).toBe('online');
  });

  it('cai na hora quando o navegador perde a rede e volta com ela', async () => {
    connection.startConnectionMonitor(ping);
    await flush();
    onLine = false;
    window.dispatchEvent(new Event('offline'));
    expect(connection.getConnectionStatus()).toBe('offline');
    onLine = true;
    window.dispatchEvent(new Event('online'));
    expect(connection.getConnectionStatus()).toBe('connecting');
    await flush();
    expect(connection.getConnectionStatus()).toBe('online');
  });

  it('a espera pela primeira checagem tem limite', async () => {
    ping.mockReturnValue(new Promise(() => {}));
    connection.startConnectionMonitor(ping);
    const settled = vi.fn();
    void connection.whenConnectionSettled(500).then(settled);
    await vi.advanceTimersByTimeAsync(499);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalled();
    expect(connection.getConnectionStatus()).toBe('connecting');
  });
});
