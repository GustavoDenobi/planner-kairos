import { createContext, useContext } from 'react';
import type { Library } from '../data/library';

export const LibraryContext = createContext<Library | null>(null);

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) {
    throw new Error('useLibrary must be used within LibraryContext.Provider');
  }
  return library;
}
