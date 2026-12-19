import { useCallback, useEffect, useState } from 'react';
import { useLibrary } from '../app/library-context';
import type { Category } from '../data/categories';

/** Categorias cadastradas; `null` enquanto carrega. */
export function useCategories() {
  const { categories: store } = useLibrary();
  const [categories, setCategories] = useState<Category[] | null>(null);

  const reload = useCallback(async () => {
    try {
      setCategories(await store.list());
    } catch (error) {
      console.error('Falha ao listar as categorias', error);
      setCategories((current) => current ?? []);
    }
  }, [store]);
  useEffect(() => {
    void reload();
  }, [reload]);

  return { categories, setCategories, reload };
}
