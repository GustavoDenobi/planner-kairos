import { createContext, useContext } from 'react';

export type ReaderChrome = {
  /** A barra de controles está visível (em tela cheia ela some até um toque). */
  controlsVisible: boolean;
};

export const ReaderChromeContext = createContext<ReaderChrome>({ controlsVisible: true });

/** Estado da barra de controles do leitor, para conteúdos renderizados dentro dela. */
export function useReaderChrome(): ReaderChrome {
  return useContext(ReaderChromeContext);
}
