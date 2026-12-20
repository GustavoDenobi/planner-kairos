/**
 * Estado único de conexão do app. O `navigator.onLine` só diz se há rede (Wi-Fi sem
 * internet conta como "online"); aqui quem decide é a resposta do servidor.
 */
export type ConnectionStatus = 'connecting' | 'online' | 'offline';

/** Intervalos entre as novas tentativas enquanto está sem conexão; o último se repete. */
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000];
const LAST_CONTACT_KEY = 'planner-kairos:last-server-contact';
const LAST_CONTACT_SAVE_INTERVAL_MS = 30_000;

let ping: (() => Promise<boolean>) | null = null;
let status: ConnectionStatus = 'connecting';
let inflight: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryIndex = 0;
let lastContactAt: number | null = null;
let lastContactSavedAt = 0;
const listeners = new Set<() => void>();

function hasNetwork(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine;
}

function setStatus(next: ConnectionStatus) {
  if (status === next) {
    return;
  }
  status = next;
  listeners.forEach((listener) => listener());
}

function clearRetry() {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function goOffline() {
  setStatus('offline');
  clearRetry();
  const delay = RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)];
  retryIndex += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    // Em segundo plano não tenta; a volta ao app dispara uma nova checagem.
    if (document.visibilityState === 'visible') {
      void checkConnection();
    }
  }, delay);
}

/** Qualquer resposta do servidor confirma a conexão. */
export function reportServerResponse() {
  if (!ping) {
    return;
  }
  lastContactAt = Date.now();
  if (lastContactAt - lastContactSavedAt > LAST_CONTACT_SAVE_INTERVAL_MS) {
    lastContactSavedAt = lastContactAt;
    try {
      localStorage.setItem(LAST_CONTACT_KEY, String(lastContactAt));
    } catch {
      // Sem espaço ou sem permissão: o horário vale só nesta abertura.
    }
  }
  clearRetry();
  retryIndex = 0;
  setStatus('online');
}

/** Uma chamada falhou ou demora demais: confirma com um ping antes de mudar o estado. */
export function reportServerSilence() {
  if (ping && status === 'online') {
    void checkConnection();
  }
}

/** `announce`: mostra "conectando" enquanto espera (tentativas automáticas são silenciosas). */
export function checkConnection(options: { announce?: boolean } = {}): Promise<void> {
  if (!ping) {
    return Promise.resolve();
  }
  if (options.announce && status === 'offline' && hasNetwork()) {
    setStatus('connecting');
  }
  if (inflight) {
    return inflight;
  }
  if (!hasNetwork()) {
    goOffline();
    return Promise.resolve();
  }

  clearRetry();
  const startedAt = Date.now();
  inflight = ping()
    .catch(() => false)
    .then((reached) => {
      inflight = null;
      if (reached) {
        reportServerResponse();
        return;
      }
      // Outra chamada foi respondida enquanto o ping esperava.
      const answeredMeanwhile =
        status === 'online' && lastContactAt !== null && lastContactAt > startedAt;
      if (hasNetwork() && answeredMeanwhile) {
        return;
      }
      goOffline();
    });
  return inflight;
}

export function startConnectionMonitor(pingServer: () => Promise<boolean>) {
  if (ping) {
    return;
  }
  ping = pingServer;
  try {
    lastContactAt = Number(localStorage.getItem(LAST_CONTACT_KEY)) || null;
  } catch {
    lastContactAt = null;
  }

  window.addEventListener('offline', goOffline);
  window.addEventListener('online', () => {
    retryIndex = 0;
    void checkConnection({ announce: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      retryIndex = 0;
      void checkConnection();
    }
  });
  void checkConnection();
}

/** Sem o monitor (testes, servidor MCP) vale o que o navegador diz. */
export function getConnectionStatus(): ConnectionStatus {
  if (!ping) {
    return hasNetwork() ? 'online' : 'offline';
  }
  return status;
}

export function getLastServerContact(): number | null {
  return lastContactAt;
}

export function subscribeToConnection(listener: () => void): () => void {
  listeners.add(listener);
  const followBrowser = ping === null;
  if (followBrowser) {
    window.addEventListener('online', listener);
    window.addEventListener('offline', listener);
  }
  return () => {
    listeners.delete(listener);
    if (followBrowser) {
      window.removeEventListener('online', listener);
      window.removeEventListener('offline', listener);
    }
  };
}

/** Resolve quando a primeira checagem termina, ou depois de `maxWaitMs`. */
export function whenConnectionSettled(maxWaitMs = Infinity): Promise<void> {
  if (getConnectionStatus() !== 'connecting') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const unsubscribe = subscribeToConnection(() => {
      if (getConnectionStatus() !== 'connecting') {
        finish();
      }
    });
    const timer = Number.isFinite(maxWaitMs) ? setTimeout(finish, maxWaitMs) : null;
    function finish() {
      if (timer) {
        clearTimeout(timer);
      }
      unsubscribe();
      resolve();
    }
  });
}
