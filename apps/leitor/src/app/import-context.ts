import { createContext, useContext } from 'react';

export type ImportContextValue = {
  /** Abre a janela de importação com os arquivos escolhidos. */
  startImport: (files: File[]) => void;
  /** Muda a cada importação concluída, para as listas se atualizarem. */
  version: number;
};

export const ImportContext = createContext<ImportContextValue | null>(null);

export function useImport(): ImportContextValue {
  const value = useContext(ImportContext);
  if (!value) {
    throw new Error('useImport must be used within ImportProvider');
  }
  return value;
}
