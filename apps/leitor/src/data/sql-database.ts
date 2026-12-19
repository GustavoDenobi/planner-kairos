export type SqlValue = string | number | null;

export type SqlStatement = { sql: string; params?: SqlValue[] };

/** O mínimo que o app precisa do SQLite, para trocar o motor por plataforma. */
export type SqlDatabase = {
  query: <T>(sql: string, params?: SqlValue[]) => Promise<T[]>;
  /** Executa tudo ou nada. */
  run: (statements: SqlStatement[]) => Promise<void>;
};
