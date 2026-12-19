import { useCallback, useEffect, useState } from 'react';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'kairos:sidebar-collapsed';

function getInitialCollapsed(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
}

/** Estado recolhido/expandido da barra lateral (desktop), lembrado entre sessões. */
export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  }, [collapsed]);

  const toggle = useCallback(() => setCollapsed((value) => !value), []);

  return { collapsed, toggle };
}
