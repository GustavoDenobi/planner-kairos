import { useCallback } from 'react';
import { IconChevronLeft, IconChevronRight } from '@kairos/ui/icons';
import type { ScoreAnnotation, ScoreTocEntry } from '../format';
import { toNormalizedCoords } from '../geometry';
import type { ScoreReaderController } from '../ui';
import { ScoreTocEditor, ScoreTocPanel, type TocSuggestionResult } from './ScoreTocEditor';
import { ScoreTocOverlay } from './ScoreTocOverlay';
import type { ScoreNavigationController } from './useScoreNavigation';

type NavigationProps<T extends ScoreAnnotation> = {
  navigation: ScoreNavigationController;
  reader: ScoreReaderController<T>;
};

/** Entradas do sumário por cima de uma página (slot `pageOverlay`). */
export function ScoreNavigationOverlay<T extends ScoreAnnotation>({
  navigation,
  reader,
  pageNumber,
}: NavigationProps<T> & { pageNumber: number }) {
  const { isPicking } = navigation;
  return (
    <>
      {navigation.tocEditorOpen || navigation.tocPanelOpen ? (
        <ScoreTocOverlay
          entries={navigation.tocEntries}
          pageNumber={pageNumber}
          onEntryPress={(entry) => navigation.goToTocEntry(entry, reader)}
          inverted={reader.inverted}
          disabled={reader.viewport.isGesturing || isPicking}
        />
      ) : null}
      {isPicking ? (
        <button
          type="button"
          className="absolute inset-0 z-30 cursor-crosshair bg-primary/5"
          aria-label="Selecionar posição na partitura"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const { x, y } = toNormalizedCoords(event.clientX, event.clientY, rect);
            navigation.pick({ pageNumber, x, y });
          }}
        />
      ) : null}
    </>
  );
}

/** Aviso com o que tocar na partitura, enquanto se marca uma posição. */
function PickingBar<T extends ScoreAnnotation>({
  navigation,
  reader,
  tocPickHint,
}: NavigationProps<T> & { tocPickHint: string }) {
  const { currentPage, numPages } = reader;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-4">
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-lg border border-primary bg-primary/90 px-4 py-2 text-sm font-medium text-white shadow-md">
        {reader.navigation === 'horizontal' && (
          <>
            <button
              type="button"
              onClick={() => reader.turnPage('prev')}
              disabled={currentPage <= 1}
              aria-label="Página anterior"
              className="rounded border border-white/40 p-1 hover:bg-white/10 disabled:opacity-40"
            >
              <IconChevronLeft className="h-4 w-4" />
            </button>
            <span className="tabular-nums">
              {currentPage}/{numPages}
            </span>
            <button
              type="button"
              onClick={() => reader.turnPage('next')}
              disabled={currentPage >= numPages}
              aria-label="Próxima página"
              className="rounded border border-white/40 p-1 hover:bg-white/10 disabled:opacity-40"
            >
              <IconChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
        <p>{tocPickHint}</p>
        <button
          type="button"
          onClick={navigation.cancelPick}
          data-score-pick-cancel
          className="rounded border border-white/40 px-2 py-0.5 text-xs hover:bg-white/10"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

type ScoreNavigationPanelsProps<T extends ScoreAnnotation> = NavigationProps<T> & {
  lockedTocEntryIds?: ReadonlySet<string>;
  /** Sugestão automática de entradas; sem ela, o botão não aparece. */
  onSuggestToc?: () => Promise<TocSuggestionResult>;
  tocPickHint?: string;
};

/** Janelas do sumário; ficam dentro do `ScoreReader`. */
export function ScoreNavigationPanels<T extends ScoreAnnotation>({
  navigation,
  reader,
  lockedTocEntryIds,
  onSuggestToc,
  tocPickHint = 'Toque na partitura para marcar a posição da entrada',
}: ScoreNavigationPanelsProps<T>) {
  const {
    tocEntries,
    tocStore,
    setTocEditorOpen,
    setTocPickActive,
    setTocPickResult,
  } = navigation;
  const consumeTocPick = useCallback(() => setTocPickResult(null), [setTocPickResult]);

  return (
    <>
      {navigation.isPicking ? (
        <PickingBar navigation={navigation} reader={reader} tocPickHint={tocPickHint} />
      ) : null}
      <ScoreTocPanel
        open={navigation.tocPanelOpen}
        entries={tocEntries}
        lockedEntryIds={lockedTocEntryIds}
        canManage={tocStore != null}
        onClose={() => navigation.setTocPanelOpen(false)}
        onEntryPress={(entry) => navigation.goToTocEntry(entry, reader)}
        onEdit={() => setTocEditorOpen(true)}
      />
      {tocStore ? (
        <ScoreTocEditor
          open={navigation.tocEditorOpen}
          entries={tocEntries}
          numPages={reader.numPages}
          currentPage={reader.currentPage}
          pickActive={navigation.tocPickActive}
          lastPick={navigation.tocPickResult}
          onPickConsumed={consumeTocPick}
          onClose={() => {
            setTocEditorOpen(false);
            setTocPickActive(false);
            setTocPickResult(null);
          }}
          onRequestPick={setTocPickActive}
          onCreate={async (input) => void (await tocStore.create(input))}
          onUpdate={async (id, input) => void (await tocStore.update(id, input))}
          onDelete={tocStore.delete}
          onReorder={async (orderedIds) => void (await tocStore.reorder(orderedIds))}
          onSuggest={onSuggestToc}
          onCreateMany={async (inputs) => {
            const created: ScoreTocEntry[] = [];
            for (const input of inputs) {
              const entry = await tocStore.create(input);
              if (entry) {
                created.push(entry);
              }
            }
            // Com entradas já existentes, mantém o sumário na ordem das páginas.
            if (created.length > 0 && tocEntries.length > 0) {
              const ordered = [...tocEntries, ...created].sort(
                (left, right) =>
                  left.targetPageNumber - right.targetPageNumber ||
                  (left.targetY ?? 0) - (right.targetY ?? 0),
              );
              await tocStore.reorder(ordered.map((entry) => entry.id));
            }
            return created.length;
          }}
        />
      ) : null}
    </>
  );
}
