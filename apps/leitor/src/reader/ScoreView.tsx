import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ScoreDraftBase } from '@kairos/reader/annotations';
import type { ScoreAnnotation } from '@kairos/reader/format';
import {
  ScoreNavigationOverlay,
  ScoreNavigationPanels,
  ScoreShortcutsButton,
} from '@kairos/reader/navigation';
import {
  continueSetlist,
  handleSetlistKey,
  SetlistFullscreenHeader,
  SetlistNextButton,
  type SetlistNavigation,
} from '@kairos/reader/setlist';
import {
  AnnotationLayerVisibilityDropdown,
  readerIconButtonClass,
  readerMoreOptionClass,
  ScoreReader,
  useScoreReader,
} from '@kairos/reader/ui';
import { MetronomeBar } from '@kairos/tools/MetronomeBar';
import { ReaderChromeContext } from '@kairos/tools/reader-chrome-context';
import { ReaderToolButtons, useReaderToolPanels } from '@kairos/tools/ReaderToolButtons';
import { RecorderBar } from '@kairos/tools/RecorderBar';
import { useStudyRecordingSession } from '@kairos/tools/recording-session-context';
import { TranspositionModal, type TransposePartOption } from '@kairos/tools/TranspositionModal';
import { TunerBar } from '@kairos/tools/TunerBar';
import { useTunerTransposeControls } from '@kairos/tools/useTunerTransposeControls';
import { BackButton } from '@kairos/ui/BackButton';
import { IconMusic, IconShare } from '@kairos/ui/icons';
import { MarkdownContent } from '@kairos/ui/MarkdownContent';
import { ReaderCloseContext } from '@kairos/ui/reader-close-context';
import { Toast } from '@kairos/ui/Toast';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useLibrary } from '../app/library-context';
import { annotationToolPreferences, readerPreferences } from '../app/preferences';
import { useFileShare } from '../app/useFileShare';
import { LOCAL_LIBRARY_ID, LOCAL_USER_ID } from '../data/recordings';
import type { AnnotationInput } from '../data/repertoire';
import type { ScoreContent } from './load-score';
import { useScoreAnnotations } from './useScoreAnnotations';
import { useScoreAudio } from './useScoreAudio';
import { useStoredNavigation } from './useStoredNavigation';

const NO_PARTS: TransposePartOption[] = [];
const PERSONAL_LAYER = 'personal';

const renderNoteBody = (body: string) => <MarkdownContent markdown={body} compact />;
const completeDraft = (base: ScoreDraftBase): AnnotationInput => base;
const createDraft = (input: AnnotationInput): ScoreAnnotation => ({
  ...input,
  id: `draft-${crypto.randomUUID()}`,
  layer: PERSONAL_LAYER,
  updatedAt: new Date().toISOString(),
});
const toCreateInput = (draft: ScoreAnnotation): AnnotationInput => draft;
const canErase = () => true;
/** Gravar no aparelho é barato; assim quase nada se perde se o app for encerrado. */
const AUTO_SAVE_DELAY_MS = 800;

/** O item de um setlist que esta partitura é. */
export type SetlistPlayback = {
  navigation: SetlistNavigation;
  pdf: PDFDocumentProxy;
  initialPage: number;
  entryDirection?: 'next' | 'prev';
  /** A tela cheia continua de uma obra para a outra. */
  fullscreenRef: MutableRefObject<boolean>;
  /** Grava as anotações pendentes antes de trocar de obra. */
  flushRef: MutableRefObject<() => void>;
};

type ScoreViewProps = {
  url: string;
  content: ScoreContent;
  /** Página em que a partitura abre; num setlist, vale a do item. */
  initialPage?: number;
  setlist?: SetlistPlayback;
};

/** Leitor do app: o `ScoreReader` compartilhado com as ferramentas de estudo em volta. */
export function ScoreView({ url, content, initialPage, setlist }: ScoreViewProps) {
  const { score } = content;
  const { repertoire } = useLibrary();
  const closeTo = useContext(ReaderCloseContext);
  const { annotations, store } = useScoreAnnotations(
    repertoire,
    score.fileId,
    content.annotations,
  );
  const [annotationsVisible, setAnnotationsVisible] = useState(true);
  const isVisible = useCallback(() => annotationsVisible, [annotationsVisible]);
  const [message, setMessage] = useState<string | null>(null);
  const { share, sharing, shareModal } = useFileShare(setMessage);
  const audio = useScoreAudio(score.pieceId, content.audios, setMessage);
  const navigation = useStoredNavigation(
    score.fileId,
    content,
    useCallback(() => setMessage('Não foi possível salvar a nova ordem.'), []),
  );

  const recording = useStudyRecordingSession();
  const closeToolbarPanelRef = useRef<() => void>(() => {});
  const toolPanels = useReaderToolPanels({
    canRecord: true,
    onOpen: () => closeToolbarPanelRef.current(),
  });
  const tuner = useTunerTransposeControls({ userId: LOCAL_USER_ID, partOptions: NO_PARTS });

  const reader = useScoreReader<ScoreAnnotation, AnnotationInput>({
    url,
    preloadedPdf: setlist?.pdf,
    initialPage: setlist?.initialPage ?? initialPage,
    entryDirection: setlist?.entryDirection,
    initialFullscreen: setlist?.fullscreenRef.current,
    annotations,
    canAnnotate: true,
    store,
    completeDraft,
    createDraft,
    toCreateInput,
    autoSaveDelayMs: AUTO_SAVE_DELAY_MS,
    canErase,
    isVisible,
    preferences: readerPreferences,
    toolPreferences: annotationToolPreferences,
    interactionLocked: navigation.isPicking,
    onBeforeAnnotating: toolPanels.closePracticePanels,
    onFullscreenChange: (fullscreen) => {
      if (setlist) {
        setlist.fullscreenRef.current = fullscreen;
      }
    },
    onPastEdge: setlist
      ? (direction) => continueSetlist(setlist.navigation, direction)
      : undefined,
    onKeyDown: (event): boolean =>
      handleSetlistKey(event, setlist?.navigation, reader.isAnnotating) ||
      navigation.handleKey(event, reader),
  });
  const { currentPage, isAnnotating, pdf, flush, enterAnnotationMode } = reader;
  const { currentPageRef } = reader.viewport;
  closeToolbarPanelRef.current = () => reader.setToolbarPanel(null);
  useLoadingBar('pdf', reader.loading || sharing);

  const setlistFlushRef = setlist?.flushRef;
  useEffect(() => {
    if (!setlistFlushRef) {
      return;
    }
    setlistFlushRef.current = flush;
    return () => {
      if (setlistFlushRef.current === flush) {
        setlistFlushRef.current = () => {};
      }
    };
  }, [flush, setlistFlushRef]);

  // O sistema pode encerrar o app a qualquer momento depois de ir para o segundo plano.
  useEffect(() => {
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    };
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => document.removeEventListener('visibilitychange', saveWhenHidden);
  }, [flush]);

  const { isSessionActive, notePage } = recording;
  useEffect(() => {
    if (isSessionActive && pdf) {
      notePage(score.fileId, currentPage);
    }
  }, [currentPage, isSessionActive, notePage, pdf, score.fileId]);

  const recordingContext = useMemo(
    () => ({
      organizationId: LOCAL_LIBRARY_ID,
      pieceId: score.pieceId,
      pieceFileId: score.fileId,
      titlePrefix: score.title,
    }),
    [score],
  );
  const getCurrentPage = useCallback(() => currentPageRef.current, [currentPageRef]);

  const scoreFile = {
    id: score.fileId,
    title: score.fileTitle,
    mimeType: score.mimeType,
    storagePath: score.storagePath,
  };

  const { metronomeOpen, tunerOpen, recorderBarVisible } = toolPanels;

  return (
    <ReaderChromeContext.Provider value={{ controlsVisible: reader.controlsVisible }}>
      <ScoreReader
        reader={reader}
        renderNoteBody={renderNoteBody}
        onOpenToc={navigation.openToc}
        slots={{
          viewTools: (
            <button
              type="button"
              onClick={audio.open}
              aria-label="Áudios da obra"
              title="Áudios da obra"
              className={readerIconButtonClass(audio.active)}
            >
              <IconMusic className="h-4 w-4" />
            </button>
          ),
          moreOptions: (
            <button
              type="button"
              onClick={() => {
                reader.setToolbarPanel(null);
                audio.open();
              }}
              className={readerMoreOptionClass}
            >
              <IconMusic className="h-4 w-4" />
              Áudios da obra
            </button>
          ),
          pageOverlay: (pageNumber) => (
            <ScoreNavigationOverlay
              navigation={navigation}
              reader={reader}
              pageNumber={pageNumber}
            />
          ),
          afterPages: <SetlistNextButton setlist={setlist?.navigation} reader={reader} />,
          header:
            reader.isFullscreen && setlist ? (
              <SetlistFullscreenHeader
                setlist={setlist.navigation}
                closeTo={closeTo}
                isAnnotating={isAnnotating}
              />
            ) : reader.isFullscreen && closeTo ? (
              <div className="flex w-full items-center gap-2 border-b border-border bg-surface/95 px-3 py-2">
                <BackButton fallbackTo={closeTo} variant="close" />
                <p className="min-w-0 flex-1 truncate text-center font-medium text-text">
                  {score.title}
                </p>
              </div>
            ) : null,
          tools: <ReaderToolButtons panels={toolPanels} buttonClassName={readerIconButtonClass} />,
          layerMenu: (
            <AnnotationLayerVisibilityDropdown
              options={[
                {
                  id: PERSONAL_LAYER,
                  label: 'Minhas anotações',
                  visible: annotationsVisible,
                  canEdit: true,
                  editValue: PERSONAL_LAYER,
                },
              ]}
              onToggle={() => setAnnotationsVisible((visible) => !visible)}
              onEditLayer={() => {
                setAnnotationsVisible(true);
                enterAnnotationMode();
              }}
              activeEditValue={isAnnotating ? PERSONAL_LAYER : null}
              isAnnotating={isAnnotating}
              pointerActive={reader.pointerActive}
              onTogglePointer={() => void reader.togglePointer()}
              buttonClassName={readerIconButtonClass(false)}
            />
          ),
          toolbarEnd: (
            <>
              <ScoreShortcutsButton navigation={navigation} />
              <button
                type="button"
                onClick={() => {
                  flush();
                  void share(scoreFile);
                }}
                disabled={sharing}
                aria-label="Compartilhar partitura"
                title="Compartilhar"
                className={readerIconButtonClass(sharing)}
              >
                <IconShare className="h-4 w-4" />
              </button>
            </>
          ),
          controlsFooter: recorderBarVisible ? (
            <RecorderBar
              context={recordingContext}
              userId={LOCAL_USER_ID}
              getCurrentPage={getCurrentPage}
            />
          ) : null,
          belowControls:
            metronomeOpen || tunerOpen || audio.bar ? (
              <>
                {metronomeOpen ? (
                  <MetronomeBar userId={LOCAL_USER_ID} onClose={toolPanels.closeMetronome} />
                ) : null}
                {tunerOpen ? (
                  <TunerBar
                    transposeSemitones={tuner.tunerTransposeSemitones}
                    referenceA4Hz={tuner.tunerReferenceA4Hz}
                    onReferenceA4Change={tuner.handleTunerReferenceA4Change}
                    transposeButtonLabel={tuner.transposeButtonLabel}
                    transposeCompactLabel={tuner.transposeCompactLabel}
                    transposeButtonHint={tuner.transposeButtonHint}
                    isTransposeActive={tuner.isTransposeActive}
                    onOpenTranspose={() => tuner.setTransposeModalOpen(true)}
                    microphoneBlocked={recording.isMicrophoneClaimed}
                  />
                ) : null}
                {audio.bar}
              </>
            ) : null,
        }}
      >
        <ScoreNavigationPanels navigation={navigation} reader={reader} />
        {audio.picker}
        {shareModal}
        <TranspositionModal
          open={tuner.transposeModalOpen}
          onClose={() => tuner.setTransposeModalOpen(false)}
          partOptions={NO_PARTS}
          semitones={tuner.tunerTransposeSemitones}
          selectedPartId={tuner.tunerTransposePartId}
          onSemitonesChange={tuner.handleTransposeSemitonesChange}
          onPartPresetChange={tuner.handleTransposePartPresetChange}
        />
      </ScoreReader>
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </ReaderChromeContext.Provider>
  );
}
