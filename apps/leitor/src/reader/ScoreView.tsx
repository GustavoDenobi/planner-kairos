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
  buildMeasureMap,
  measureKey,
  paperOrder,
  performanceOrder,
  samePosition,
  stepsOf,
  type MeasureJump,
  type MeasurePosition,
  type PerformanceStep,
  type SystemBand,
} from '@kairos/reader/render';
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
  ScoreReader,
  SystemBandsEditor,
  useScoreReader,
} from '@kairos/reader/ui';
import { MetronomeBar } from '@kairos/tools/MetronomeBar';
import { useMetronome } from '@kairos/tools/useMetronome';
import { ReaderChromeContext } from '@kairos/tools/reader-chrome-context';
import { ReaderToolButtons, useReaderToolPanels } from '@kairos/tools/ReaderToolButtons';
import { RecorderBar } from '@kairos/tools/RecorderBar';
import { useStudyRecordingSession } from '@kairos/tools/recording-session-context';
import { TranspositionModal, type TransposePartOption } from '@kairos/tools/TranspositionModal';
import { TunerBar } from '@kairos/tools/TunerBar';
import { useTunerTransposeControls } from '@kairos/tools/useTunerTransposeControls';
import { BackButton } from '@kairos/ui/BackButton';
import { IconMusic, IconSettings } from '@kairos/ui/icons';
import { MarkdownContent } from '@kairos/ui/MarkdownContent';
import { ReaderCloseContext } from '@kairos/ui/reader-close-context';
import { Toast } from '@kairos/ui/Toast';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useLibrary } from '../app/library-context';
import { annotationToolPreferences, readerPreferences } from '../app/preferences';
import { LOCAL_LIBRARY_ID, LOCAL_USER_ID } from '../data/recordings';
import type { AnnotationInput } from '../data/repertoire';
import type { ScoreContent } from './load-score';
import { useScoreAnnotations } from './useScoreAnnotations';
import { useScoreAudio } from './useScoreAudio';
import { useStoredNavigation } from './useStoredNavigation';
import { AutoAdvanceProgress } from './AutoAdvanceProgress';
import { LineReadingSettingsModal } from './LineReadingSettingsModal';
import { JumpButtons } from './JumpButtons';
import { JumpPickBar } from './JumpPickBar';
import { MeasureLayer } from './MeasureLayer';
import { PassChoiceModal, type PassChoice } from './PassChoiceModal';
import { useAutoAdvance, type MeasureRef } from './useAutoAdvance';
import { useSystemLayout } from './useSystemLayout';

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
const LEAD_BEATS_KEY = 'leitor-musical:avanco-antecipa';
/** Por padrão a próxima linha aparece um tempo antes do fim. */
const DEFAULT_LEAD_BEATS = 1;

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
  const { annotations, store } = useScoreAnnotations(repertoire, score.fileId, content.annotations);
  const [annotationsVisible, setAnnotationsVisible] = useState(true);
  const isVisible = useCallback(() => annotationsVisible, [annotationsVisible]);
  const [message, setMessage] = useState<string | null>(null);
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
  const tuner = useTunerTransposeControls({
    userId: LOCAL_USER_ID,
    partOptions: NO_PARTS,
  });

  const metronome = useMetronome({ userId: LOCAL_USER_ID });
  const systemLayout = useSystemLayout(score.fileId);

  const reader = useScoreReader<ScoreAnnotation, AnnotationInput>({
    url,
    lineModeAvailable: true,
    systemBoundaries: systemLayout.boundariesByPage,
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
    onPastEdge: setlist ? (direction) => continueSetlist(setlist.navigation, direction) : undefined,
    onKeyDown: (event): boolean =>
      handleSetlistKey(event, setlist?.navigation, reader.isAnnotating) ||
      navigation.handleKey(event, reader),
  });
  const { currentPage, isAnnotating, pdf, flush, enterAnnotationMode } = reader;

  // Compassos de cada sistema, numerados por item do Sumário.
  const { manualBarsFor, measureSettingsFor } = systemLayout;
  const { systemBandsFor, systemBandsVersion, numPages } = reader;
  const barsFor = useCallback(
    (page: number, index: number, band: SystemBand | undefined) =>
      manualBarsFor(page, index) ?? band?.bars ?? [],
    [manualBarsFor],
  );
  const measureMap = useMemo(
    () =>
      buildMeasureMap({
        numPages,
        bandsFor: systemBandsFor,
        barsFor,
        tocEntries: navigation.tocEntries,
        changeFor: measureSettingsFor,
      }),
    // systemBandsVersion: a detecção terminou mais uma página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      barsFor,
      measureSettingsFor,
      navigation.tocEntries,
      numPages,
      systemBandsFor,
      systemBandsVersion,
    ],
  );
  // Os compassos na ordem do papel e os saltos (ordem de execução).
  const paper = useMemo(() => paperOrder(measureMap), [measureMap]);
  const paperIndex = useMemo(
    () => new Map(paper.map((measure, index) => [measureKey(measure), index])),
    [paper],
  );
  const { jumps, setJumps } = systemLayout;
  const numberOf = (position: MeasurePosition) =>
    measureMap.get(position.pageNumber)?.[position.index]?.measures[position.measure]?.number;
  const orderFrom = (position: MeasurePosition): PerformanceStep[] | null => {
    const at = paperIndex.get(measureKey(position));
    return at === undefined ? null : performanceOrder(paper, jumps, at);
  };
  // Onde começar a tocar (escolhido tocando num compasso, com o metrônomo
  // parado); `step` é a passada escolhida, quando o compasso repete.
  const [startAt, setStartAt] = useState<(MeasureRef & { step: number | null }) | null>(null);
  const [passChoice, setPassChoice] = useState<PassChoice | null>(null);
  /** Destino do último salto feito pelo botão; pulsa por um instante. */
  const [landing, setLanding] = useState<{ to: MeasurePosition; token: number } | null>(null);
  useEffect(() => {
    if (!landing) return;
    const timer = window.setTimeout(() => setLanding(null), 2400);
    return () => window.clearTimeout(timer);
  }, [landing]);
  /** Tocar num compasso: se ele toca mais de uma vez, pergunta qual passada. */
  const pickStart = (measure: MeasureRef | null) => {
    if (!measure) {
      setStartAt(null);
      return;
    }
    const steps = orderFrom(measure) ?? [];
    const at = paperIndex.get(measureKey(measure));
    const occurrences = at === undefined ? [] : stepsOf(steps, at);
    if (occurrences.length <= 1) {
      setStartAt({ ...measure, step: occurrences[0] ?? null });
      return;
    }
    setPassChoice({
      measure,
      number: numberOf(measure) ?? null,
      options: occurrences.map((step) => {
        // De onde se chega a esta passada: o último salto antes dela.
        let from = step;
        while (from > 0 && steps[from - 1].paper === steps[from].paper - 1) from -= 1;
        const via = from > 0 ? numberOf(paper[steps[from - 1].paper]) : undefined;
        return {
          step,
          pass: steps[step].pass,
          detail: via != null && steps[step].pass > 1 ? `depois do salto no c. ${via}` : null,
        };
      }),
    });
  };
  /** D.C.: o primeiro compasso da peça (item do Sumário) da linha no topo. */
  const pieceStart = (): MeasureRef | null => {
    const top = reader.getLineSystem()?.current;
    if (!top) return null;
    let { pageNumber, index } = top;
    for (;;) {
      if ((measureMap.get(pageNumber)?.[index]?.tocEntries.length ?? 0) > 0) break;
      if (index > 0) {
        index -= 1;
        continue;
      }
      let previous = pageNumber - 1;
      while (previous >= 1 && (measureMap.get(previous)?.length ?? 0) === 0) previous -= 1;
      if (previous < 1) break;
      pageNumber = previous;
      index = (measureMap.get(previous)?.length ?? 1) - 1;
    }
    return { pageNumber, index, measure: 0 };
  };
  // Quantos tempos antes do fim da linha a tela avança (guardado no aparelho).
  const [leadBeats, setLeadBeats] = useState(() => {
    const stored = localStorage.getItem(LEAD_BEATS_KEY);
    const value = stored === null ? DEFAULT_LEAD_BEATS : Number(stored);
    return Number.isFinite(value) && value >= 0 ? value : DEFAULT_LEAD_BEATS;
  });
  const changeLeadBeats = (value: number) => {
    setLeadBeats(value);
    try {
      localStorage.setItem(LEAD_BEATS_KEY, String(value));
    } catch {
      // Sem espaço: vale até fechar o app.
    }
  };
  const autoAdvance = useAutoAdvance({
    getPlan: () => {
      const start = startAt ?? pieceStart();
      if (!start) return null;
      const steps = orderFrom(start);
      if (!steps) return null;
      const at = paperIndex.get(measureKey(start))!;
      return {
        paper,
        steps,
        // D.C. começa do início da peça; um compasso escolhido, da passada dele.
        startStep: startAt ? (startAt.step ?? stepsOf(steps, at)[0] ?? 0) : 0,
      };
    },
    leadBeats,
    reader,
    metronome,
  });
  /** "12" ou "12 (2ª vez)", quando o compasso repete. */
  const startLabel = (start: MeasureRef & { step: number | null }) => {
    const number = numberOf(start) ?? '?';
    const steps = orderFrom(start) ?? [];
    const at = paperIndex.get(measureKey(start));
    const repeats = at !== undefined && stepsOf(steps, at).length > 1;
    const pass = start.step != null ? steps[start.step]?.pass : undefined;
    return repeats && pass ? `${number} (${pass}ª vez)` : String(number);
  };
  /** Escolhendo na partitura o destino de um salto (de onde sai e em que vez). */
  const [jumpPick, setJumpPick] = useState<{ from: MeasurePosition; pass: number } | null>(null);
  useEffect(() => {
    if (!reader.editingLines) setJumpPick(null);
  }, [reader.editingLines]);
  const addJump = (pick: { from: MeasurePosition; pass: number }, to: MeasureJump['to']) => {
    setJumps((list) => [
      ...list.filter((jump) => !(samePosition(jump.from, pick.from) && jump.pass === pick.pass)),
      { from: pick.from, pass: pick.pass, to },
    ]);
    setJumpPick(null);
  };
  /** Saltos marcados no ajuste de compassos, por compasso de origem. */
  const jumpsEditing = (pageNumber: number) => ({
    of: (index: number, measure: number) =>
      jumps
        .filter((jump) => samePosition(jump.from, { pageNumber, index, measure }))
        .map((jump) => ({
          key: `${measureKey(jump.from)}>${jump.pass}`,
          pass: jump.pass,
          label: jump.to === 'end' ? 'o fim' : `c. ${numberOf(jump.to) ?? '?'}`,
        })),
    startPick: (index: number, measure: number) => {
      const from = { pageNumber, index, measure };
      // Começa pela primeira passada ainda sem salto neste compasso.
      const used = new Set(jumps.filter((jump) => samePosition(jump.from, from)).map((j) => j.pass));
      let pass = 1;
      while (used.has(pass)) pass += 1;
      setJumpPick({ from, pass });
    },
    picking: jumpPick !== null,
    pick: (index: number, measure: number) => {
      if (jumpPick) addJump(jumpPick, { pageNumber, index, measure });
    },
    remove: (key: string) =>
      setJumps((list) => list.filter((jump) => `${measureKey(jump.from)}>${jump.pass}` !== key)),
  });
  const { tocStore } = navigation;
  const [lineSettingsOpen, setLineSettingsOpen] = useState(false);
  const lineSettingsButton = (
    <button
      type="button"
      onClick={() => setLineSettingsOpen(true)}
      aria-label="Configurar a leitura linha a linha"
      title="Linhas por toque e antecipação do avanço"
      className={readerIconButtonClass(false)}
    >
      <IconSettings className="h-4 w-4" />
    </button>
  );
  const { currentPageRef } = reader.viewport;
  closeToolbarPanelRef.current = () => reader.setToolbarPanel(null);
  useLoadingBar('pdf', reader.loading);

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

  const { metronomeOpen, tunerOpen, recorderBarVisible } = toolPanels;

  return (
    <ReaderChromeContext.Provider value={{ controlsVisible: reader.controlsVisible }}>
      <ScoreReader
        reader={reader}
        renderNoteBody={renderNoteBody}
        onOpenToc={navigation.openToc}
        slots={{
          pageOverlay: (pageNumber) =>
            reader.editingLines ? (
              <SystemBandsEditor
                bands={reader.systemBandsFor(pageNumber) ?? []}
                isManual={systemLayout.boundariesByPage.has(pageNumber)}
                onChange={(values) => systemLayout.setPageBoundaries(pageNumber, values)}
                onReset={() => systemLayout.setPageBoundaries(pageNumber, null)}
                measures={measureMap.get(pageNumber)}
                barsFor={(index) =>
                  barsFor(pageNumber, index, reader.systemBandsFor(pageNumber)?.[index])
                }
                onBarsChange={(index, bars) => systemLayout.setBars(pageNumber, index, bars)}
                onMeasureChange={(index, measure, change) =>
                  systemLayout.setMeasureSettings(pageNumber, index, measure, change)
                }
                jumps={jumpsEditing(pageNumber)}
                onAddTocEntry={
                  tocStore
                    ? (index, label) => {
                        const band = reader.systemBandsFor(pageNumber)?.[index];
                        void tocStore
                          .create({
                            label,
                            targetPageNumber: pageNumber,
                            targetX: null,
                            targetY: band ? band.top : null,
                          })
                          .catch(() => setMessage('Não foi possível criar o item do Sumário.'));
                      }
                    : undefined
                }
                onRemoveTocEntry={
                  tocStore
                    ? (id) => {
                        void tocStore
                          .delete(id)
                          .catch(() => setMessage('Não foi possível tirar o item do Sumário.'));
                      }
                    : undefined
                }
              />
            ) : (
              <>
                {reader.lineMode && autoAdvance.enabled ? (
                  <MeasureLayer
                    pageNumber={pageNumber}
                    bands={reader.systemBandsFor(pageNumber) ?? []}
                    systems={measureMap.get(pageNumber)}
                    current={autoAdvance.current}
                    startAt={startAt}
                    onPickStart={
                      // Só com o metrônomo aberto e parado: fora dele, o toque é da leitura.
                      toolPanels.metronomeOpen && !metronome.isPlaying ? pickStart : undefined
                    }
                    dark={reader.colorMode === 'dark'}
                  />
                ) : null}
                {reader.lineModeOn ? (
                  <JumpButtons
                    pageNumber={pageNumber}
                    bands={reader.systemBandsFor(pageNumber) ?? []}
                    systems={measureMap.get(pageNumber)}
                    jumps={jumps}
                    numberOf={numberOf}
                    onJump={(to) => {
                      reader.goToLineSystem(to.pageNumber, to.index);
                      setLanding((previous) => ({ to, token: (previous?.token ?? 0) + 1 }));
                    }}
                    landing={landing}
                  />
                ) : null}
                <ScoreNavigationOverlay
                  navigation={navigation}
                  reader={reader}
                  pageNumber={pageNumber}
                />
              </>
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
          tools: (
            <>
              <button
                type="button"
                onClick={audio.open}
                aria-label="Áudios da obra"
                title="Áudios da obra"
                className={readerIconButtonClass(audio.active)}
              >
                <IconMusic className="h-4 w-4" />
              </button>
              <ReaderToolButtons panels={toolPanels} buttonClassName={readerIconButtonClass} />
            </>
          ),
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
          toolbarEnd: <ScoreShortcutsButton navigation={navigation} />,
          readingSettings: lineSettingsButton,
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
                  <MetronomeBar
                    userId={LOCAL_USER_ID}
                    metronome={metronome}
                    onClose={toolPanels.closeMetronome}
                    extra={
                      <>
                        {autoAdvance.enabled && !metronome.isPlaying ? (
                          <button
                            type="button"
                            onClick={() => setStartAt(null)}
                            title={
                              startAt
                                ? 'Voltar a começar do início da peça (D.C.)'
                                : 'Começa do início da peça. Toque num compasso para começar dele.'
                            }
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-border/60 px-2.5 text-sm text-text hover:bg-border"
                          >
                            {startAt ? `Do compasso ${startLabel(startAt)} ×` : 'D.C.'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            // Um lugar só: ligar o avanço já põe a leitura linha a linha.
                            if (!autoAdvance.enabled && !reader.lineModeOn) {
                              reader.setReadingMode('lines');
                            }
                            autoAdvance.setEnabled((on) => !on);
                          }}
                          aria-pressed={autoAdvance.enabled}
                          title="Avançar as linhas com o metrônomo"
                          className={`inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-2.5 text-sm ${
                            autoAdvance.enabled
                              ? 'bg-primary text-white'
                              : 'bg-border/60 text-text hover:bg-border'
                          }`}
                        >
                          {autoAdvance.enabled ? 'Avanço: auto' : 'Avanço: manual'}
                        </button>
                        {lineSettingsButton}
                      </>
                    }
                    bottomEdge={
                      autoAdvance.active ? (
                        <AutoAdvanceProgress progress={autoAdvance.progress} />
                      ) : null
                    }
                  />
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
        {jumpPick ? (
          <JumpPickBar
            fromNumber={numberOf(jumpPick.from) ?? null}
            pass={jumpPick.pass}
            onPass={(pass) => setJumpPick({ ...jumpPick, pass })}
            onEnd={() => addJump(jumpPick, 'end')}
            onCancel={() => setJumpPick(null)}
          />
        ) : null}
        <PassChoiceModal
          choice={passChoice}
          onClose={() => setPassChoice(null)}
          onChoose={(step) => {
            if (passChoice) setStartAt({ ...passChoice.measure, step });
            setPassChoice(null);
          }}
        />
        <LineReadingSettingsModal
          open={lineSettingsOpen}
          onClose={() => setLineSettingsOpen(false)}
          lineStep={reader.lineStep}
          onLineStep={reader.setLineStep}
          leadBeats={leadBeats}
          onLeadBeats={changeLeadBeats}
        />
        <ScoreNavigationPanels navigation={navigation} reader={reader} />
        {audio.picker}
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
