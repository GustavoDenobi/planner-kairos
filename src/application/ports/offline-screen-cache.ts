/** Cópia de uma lista inteira como a tela a mostra, por pessoa e organização. */
export type CachedScreen = {
  json: string;
  cachedAt: string;
};

export type OfflineScreenName = 'tasks' | 'notices';

export type OfflineScreenCache = {
  get(
    organizationId: string,
    userId: string,
    name: OfflineScreenName,
  ): Promise<CachedScreen | null>;
  put(
    organizationId: string,
    userId: string,
    name: OfflineScreenName,
    screen: CachedScreen,
  ): Promise<void>;
  clearAll(): Promise<void>;
};
