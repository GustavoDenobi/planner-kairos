import { useMemo, useState } from 'react';
import type { ScoreShortcut, ScoreTocEntry } from '@kairos/reader/format';
import { useScoreNavigation, type ScoreNavigationStore } from '@kairos/reader/navigation';
import { useLibrary } from '../app/library-context';
import { shortcutPreferences } from '../app/preferences';

type ItemsTable<Item, Input> = {
  list: (fileId: string) => Promise<Item[]>;
  create: (fileId: string, input: Input) => Promise<Item>;
  update: (id: string, input: Partial<Input>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  reorder: (ids: string[]) => Promise<void>;
};

/** Itens de uma partitura gravados no banco e espelhados na tela. */
function useStoredItems<Item extends { id: string; sortOrder: number }, Input>(
  table: ItemsTable<Item, Input>,
  fileId: string,
  initial: Item[],
  onReorderFailed: () => void,
) {
  const [items, setItems] = useState(initial);
  const store = useMemo<ScoreNavigationStore<Item, Input>>(() => {
    const reload = async () => setItems(await table.list(fileId));
    return {
      create: async (input) => {
        const created = await table.create(fileId, input);
        await reload();
        return created;
      },
      update: async (id, input) => {
        await table.update(id, input);
        await reload();
      },
      delete: async (id) => {
        await table.remove(id);
        await reload();
      },
      reorder: async (ids) => {
        // Primeiro na tela, para o item não voltar ao lugar antigo enquanto grava.
        setItems((current) =>
          current.map((item) => ({ ...item, sortOrder: ids.indexOf(item.id) })),
        );
        try {
          await table.reorder(ids);
        } catch (error) {
          console.error('Falha ao reordenar', error);
          onReorderFailed();
          await reload();
        }
      },
    };
  }, [fileId, onReorderFailed, table]);
  return { items, store };
}

/** Sumário e atalhos da partitura aberta. */
export function useStoredNavigation(
  fileId: string,
  initial: { tocEntries: ScoreTocEntry[]; shortcuts: ScoreShortcut[] },
  onReorderFailed: () => void,
) {
  const { navigation } = useLibrary();
  const toc = useStoredItems(navigation.toc, fileId, initial.tocEntries, onReorderFailed);
  const shortcuts = useStoredItems(
    navigation.shortcuts,
    fileId,
    initial.shortcuts,
    onReorderFailed,
  );
  const [shortcutsVisible, setShortcutsVisible] = useState(
    () => shortcutPreferences.load().visible,
  );

  return useScoreNavigation({
    tocEntries: toc.items,
    tocStore: toc.store,
    shortcuts: shortcuts.items,
    shortcutStore: shortcuts.store,
    shortcutsVisible,
    onShortcutsVisibleChange: (visible) => {
      setShortcutsVisible(visible);
      shortcutPreferences.save({ visible });
    },
  });
}
