import { createContext } from 'react';

/** Destino do "X" do leitor, para o viewer repetir o botão na tela cheia. */
export const ReaderCloseContext = createContext<string | null>(null);
