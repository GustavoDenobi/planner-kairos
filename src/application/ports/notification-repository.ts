import type { Notification } from '@/domain/notifications';

export type ListNotificationsOptions = {
  limit: number;
  /** Paginação: só avisos com updated_at anterior a este instante. */
  before?: string;
  /** Só avisos com updated_at a partir deste instante. */
  since?: string;
  /** Quantos avisos pular, na mesma ordem. */
  offset?: number;
};

/** Leitura sujeita ao RLS: cada usuário só recebe os próprios avisos. */
export type NotificationRepository = {
  list(organizationId: string, options: ListNotificationsOptions): Promise<Notification[]>;
  /** Não lidas por organização (chave = organization_id). */
  countUnreadByOrg(): Promise<Record<string, number>>;
  canReceive(organizationId: string): Promise<boolean>;
  markRead(ids: string[]): Promise<void>;
  markSubjectRead(subjectId: string): Promise<void>;
  markAllRead(organizationId: string): Promise<void>;
  /** Chama onChange a cada aviso criado/alterado para o usuário. Devolve o cancelamento. */
  subscribe(userId: string, onChange: () => void): () => void;
};
