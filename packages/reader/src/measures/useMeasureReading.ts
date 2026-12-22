import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ScoreAnnotation } from '../format';
import type { ScoreNavigationController } from '../navigation';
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
} from '../render';
import type { ScoreReaderController } from '../ui';
import { untilLockedPage } from './advance-sequence';
import { excerptMeasures, type MeasureExcerpt } from './excerpt';
import type { PassChoice } from './PassChoiceModal';
import { pieceStartFrom } from './piece-start';
import { useAutoAdvance, type BeatSource, type PauseBehavior } from './useAutoAdvance';
import type { MeasureLayoutController } from './useMeasureLayout';
import { useSystemProcessing } from './useSystemProcessing';

/** Onde começar a tocar; `step` é a passada escolhida, quando o compasso repete. */
type StartAt = MeasurePosition & { step: number | null };

const NO_LOCKED_PAGES: ReadonlySet<number> = new Set();

/** Quanto tempo o destino de um salto pulsa. */
const LANDING_MS = 2400;

type Options<T extends ScoreAnnotation> = {
  reader: ScoreReaderController<T>;
  layout: MeasureLayoutController;
  navigation: Pick<ScoreNavigationController, 'tocEntries' | 'tocStore'>;
  metronome: BeatSource;
  /** Com o metrônomo fora da tela, tocar na partitura é da leitura. */
  metronomeOpen: boolean;
  /** Quantos tempos antes do fim da linha a tela avança. */
  leadBeats: number;
  onLeadBeatsChange: (beats: number) => void;
  /** Pintar na partitura o compasso que está tocando. */
  highlightPlaying: boolean;
  onHighlightPlayingChange: (on: boolean) => void;
  /** O que acontece ao pausar a rolagem automática. */
  pauseBehavior: PauseBehavior;
  onPauseBehaviorChange: (behavior: PauseBehavior) => void;
  /** Páginas que o usuário ainda não pode ver: contam na numeração, mas não tocam. */
  lockedPages?: ReadonlySet<number>;
  /** Trecho pedido (tarefa, evento): fica marcado, e a partitura abre e toca a partir dele. */
  excerpt?: MeasureExcerpt | null;
  /** Não: só marca o trecho (ex.: voltando do item seguinte do setlist). */
  openAtExcerpt?: boolean;
  /** Não deu para gravar uma mudança no Sumário. */
  onError?: (message: string) => void;
};

/**
 * Tudo dos compassos numa partitura: o mapa numerado, os saltos, de onde
 * começar a tocar e o avanço automático. Alimenta as peças de `MeasureReading`.
 */
export function useMeasureReading<T extends ScoreAnnotation>({
  reader,
  layout,
  navigation,
  metronome,
  metronomeOpen,
  leadBeats,
  onLeadBeatsChange,
  highlightPlaying,
  onHighlightPlayingChange,
  pauseBehavior,
  onPauseBehaviorChange,
  lockedPages = NO_LOCKED_PAGES,
  excerpt = null,
  openAtExcerpt = true,
  onError,
}: Options<T>) {
  const { tocEntries, tocStore } = navigation;
  const { jumps, manualBarsFor, measureChangeFor, editWith } = layout;
  const { systemBandsFor, systemBandsWith, numPages, editingLines } = reader;
  const processing = useSystemProcessing({ reader, layout });

  // Como nas anotações: mudou de página ou saiu do ajuste, grava sem esperar.
  const { flush } = layout;
  const { currentPage } = reader;
  useEffect(() => void flush(), [currentPage, editingLines, flush]);

  const edit = useMemo(() => editWith(systemBandsWith), [editWith, systemBandsWith]);

  // Compassos de cada sistema, numerados por item do Sumário.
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
        tocEntries,
        changeFor: measureChangeFor,
      }),
    [barsFor, measureChangeFor, tocEntries, numPages, systemBandsFor],
  );
  // Os compassos na ordem do papel e os saltos (ordem de execução).
  const paper = useMemo(() => paperOrder(measureMap), [measureMap]);
  const paperIndex = useMemo(
    () => new Map(paper.map((measure, index) => [measureKey(measure), index])),
    [paper],
  );
  const numberOf = (position: MeasurePosition) =>
    measureMap.get(position.pageNumber)?.[position.index]?.measures[position.measure]?.number;
  const orderFrom = (position: MeasurePosition): PerformanceStep[] | null => {
    const at = paperIndex.get(measureKey(position));
    return at === undefined ? null : performanceOrder(paper, jumps, at);
  };

  // --- De onde começar (escolhido tocando num compasso, com o metrônomo parado) ---

  const [chosenStart, setStartAt] = useState<StartAt | null>(null);
  /** Onde a execução foi pausada; vale até tocar de novo ou escolher outro começo. */
  const [pausedAt, setPausedAt] = useState<StartAt | null>(null);
  const resumeAt = pauseBehavior === 'stay' ? pausedAt : null;
  const startAt = resumeAt ?? chosenStart;
  const [passChoice, setPassChoice] = useState<PassChoice | null>(null);
  /** Tocar num compasso: se ele toca mais de uma vez, pergunta qual passada. */
  const pickStart = (measure: MeasurePosition | null) => {
    setPausedAt(null);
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
        while (from > 0 && steps[from - 1]!.paper === steps[from]!.paper - 1) from -= 1;
        const via = from > 0 ? numberOf(paper[steps[from - 1]!.paper]!) : undefined;
        const { pass } = steps[step]!;
        return {
          step,
          pass,
          detail: via != null && pass > 1 ? `depois do salto no c. ${via}` : null,
        };
      }),
    });
  };
  // --- Trecho pedido ---

  const excerptToc = excerpt?.tocEntryId ?? null;
  const excerptStart = excerpt?.start ?? null;
  const excerptEnd = excerpt?.end ?? null;
  const excerptPaper = useMemo(
    () =>
      excerptStart === null
        ? []
        : excerptMeasures(measureMap, paper, {
            tocEntryId: excerptToc,
            start: excerptStart,
            end: excerptEnd,
          }),
    [excerptEnd, excerptStart, excerptToc, measureMap, paper],
  );
  // Uma vez por trecho aberto, quando os compassos dele já são conhecidos.
  const openedExcerpt = useRef<{ pdf: unknown; key: string } | null>(null);
  const { pdf, openAtLineSystem, jumpToPage } = reader;
  const excerptKey = excerptStart === null ? '' : `${excerptToc}:${excerptStart}:${excerptEnd}`;
  const firstExcerptMeasure = excerptPaper[0];
  const stopAligning = useRef<(() => void) | null>(null);
  useEffect(() => () => stopAligning.current?.(), []);
  useEffect(() => {
    const opened = openedExcerpt.current;
    if (!pdf || (opened?.pdf === pdf && opened.key === excerptKey)) return;
    if (excerptKey && !firstExcerptMeasure) return;
    openedExcerpt.current = { pdf, key: excerptKey };
    setPausedAt(null);
    stopAligning.current?.();
    stopAligning.current = null;
    if (!firstExcerptMeasure) {
      // Outro item do setlist: o começo escolhido era do trecho anterior.
      if (opened?.key) setStartAt(null);
      return;
    }
    const { pageNumber, index, measure } = firstExcerptMeasure;
    setStartAt({ pageNumber, index, measure, step: null });
    if (!openAtExcerpt) return;
    // As páginas gravadas podem ter ficado para trás se a numeração mudou.
    if (reader.currentPage !== pageNumber) jumpToPage(pageNumber);
    stopAligning.current = openAtLineSystem(pageNumber, index);
  }, [
    excerptKey,
    firstExcerptMeasure,
    jumpToPage,
    openAtExcerpt,
    openAtLineSystem,
    pdf,
    reader.currentPage,
  ]);

  const choosePass = (step: number) => {
    if (passChoice) setStartAt({ ...passChoice.measure, step });
    setPassChoice(null);
  };
  const pieceStart = (): MeasurePosition | null => {
    const top = reader.getLineSystem()?.current;
    return top ? pieceStartFrom(top, measureMap, reader.numPages) : null;
  };
  /** "12" ou "12 (2ª vez)", quando o compasso repete. */
  const labelOfStart = (start: StartAt) => {
    const number = numberOf(start) ?? '?';
    const steps = orderFrom(start) ?? [];
    const at = paperIndex.get(measureKey(start));
    const repeats = at !== undefined && stepsOf(steps, at).length > 1;
    const pass = start.step != null ? steps[start.step]?.pass : undefined;
    return repeats && pass ? `${number} (${pass}ª vez)` : String(number);
  };

  // --- Avanço automático ---

  const autoAdvance = useAutoAdvance({
    getPlan: () => {
      const start = startAt ?? pieceStart();
      const at = start ? paperIndex.get(measureKey(start)) : undefined;
      if (at === undefined) return null;
      const steps = performanceOrder(paper, jumps, at);
      // D.C. começa do início da peça; um compasso escolhido, da passada dele.
      const startStep = startAt ? (startAt.step ?? stepsOf(steps, at)[0] ?? 0) : 0;
      return untilLockedPage(
        { paper, steps, startStep, resumed: resumeAt !== null },
        lockedPages,
      );
    },
    leadBeats,
    reader,
    metronome,
  });
  const { setEnabled: setAutoAdvance, active: advancing, current: playing } = autoAdvance;
  // Começou a tocar (o plano já foi montado): a pausa anterior está gasta.
  useEffect(() => {
    if (advancing) setPausedAt(null);
  }, [advancing]);
  /** Guarda o compasso e a passada em que parou, para continuar dali. */
  const markPause = () => {
    if (!advancing || !playing) return;
    const { pageNumber, index, measure, pass } = playing;
    const at = paperIndex.get(measureKey(playing));
    const step = (orderFrom(playing) ?? []).findIndex(
      (found) => found.paper === at && found.pass === pass,
    );
    setPausedAt({ pageNumber, index, measure, step: step < 0 ? null : step });
  };
  const togglePlay = () => {
    if (advancing) {
      markPause();
      const start = chosenStart ?? (playing && pieceStartFrom(playing, measureMap, numPages));
      if (
        pauseBehavior === 'return' &&
        start &&
        !reader.lineSystemVisible(start.pageNumber, start.index)
      ) {
        reader.goToLineSystem(start.pageNumber, start.index);
      }
    }
    return autoAdvance.togglePlay();
  };

  // Fechar o metrônomo por qualquer botão para o som: nada toca escondido.
  const { stop: stopMetronome } = metronome;
  const markPauseRef = useRef(markPause);
  markPauseRef.current = markPause;
  useEffect(() => {
    if (metronomeOpen) return;
    markPauseRef.current();
    stopMetronome();
  }, [metronomeOpen, stopMetronome]);

  /** O avanço foi pedido e espera o arquivo ser processado. */
  const advanceWhenReady = useRef(false);
  /** Já ligou sozinha, ou o usuário escolheu: não mexe mais até reabrir a partitura. */
  const advanceDecided = useRef(false);
  const toggleAutoAdvance = () => {
    advanceDecided.current = true;
    if (autoAdvance.enabled || reader.lineModeOn) {
      setAutoAdvance((on) => !on);
      return;
    }
    // Um lugar só: ligar o avanço já põe a leitura linha a linha.
    reader.setReadingMode('lines');
    if (reader.systemsReady) setAutoAdvance(true);
    else advanceWhenReady.current = true;
  };
  const { lineModeRequested, lineModeOn } = reader;
  useEffect(() => {
    if (lineModeRequested || !advanceWhenReady.current) return;
    advanceWhenReady.current = false;
    if (lineModeOn) setAutoAdvance(true);
  }, [lineModeOn, lineModeRequested, setAutoAdvance]);
  // Com os compassos já configurados, abrir o metrônomo liga a rolagem. Nunca
  // no meio de outra coisa: a leitura linha a linha muda a tela.
  const { systemsReady, setReadingMode, isAnnotating } = reader;
  const hasMeasures = useMemo(
    () => [...measureMap.values()].some((systems) => systems.some((system) => system.count > 1)),
    [measureMap],
  );
  const canAutoEnable =
    metronomeOpen &&
    systemsReady &&
    hasMeasures &&
    !metronome.isPlaying &&
    !isAnnotating &&
    !editingLines;
  useEffect(() => {
    if (!canAutoEnable || advanceDecided.current) return;
    advanceDecided.current = true;
    if (!lineModeOn) setReadingMode('lines');
    setAutoAdvance(true);
  }, [canAutoEnable, lineModeOn, setAutoAdvance, setReadingMode]);

  // --- Saltos ---

  /** Destino do último salto feito pelo botão; pulsa por um instante. */
  const [landing, setLanding] = useState<{ to: MeasurePosition; token: number } | null>(null);
  useEffect(() => {
    if (!landing) return;
    const timer = window.setTimeout(() => setLanding(null), LANDING_MS);
    return () => window.clearTimeout(timer);
  }, [landing]);
  const jumpTo = (to: MeasurePosition) => {
    reader.goToLineSystem(to.pageNumber, to.index);
    setLanding((previous) => ({ to, token: (previous?.token ?? 0) + 1 }));
  };

  /** Escolhendo na partitura o destino de um salto (de onde sai e em que vez). */
  const [jumpPick, setJumpPick] = useState<{ from: MeasurePosition; pass: number } | null>(null);
  useEffect(() => {
    if (!editingLines) setJumpPick(null);
  }, [editingLines]);
  const finishJumpPick = (to: MeasureJump['to']) => {
    if (!jumpPick) return;
    edit.addJump({ ...jumpPick, to });
    setJumpPick(null);
  };
  const jumpKey = (jump: MeasureJump) => `${measureKey(jump.from)}>${jump.pass}`;
  /** Saltos no ajuste de compassos, por compasso de origem. */
  const jumpsEditing = (pageNumber: number) => ({
    of: (index: number, measure: number) =>
      jumps
        .filter((jump) => samePosition(jump.from, { pageNumber, index, measure }))
        .map((jump) => ({
          key: jumpKey(jump),
          pass: jump.pass,
          label: jump.to === 'end' ? 'o fim' : `c. ${numberOf(jump.to) ?? '?'}`,
        })),
    startPick: (index: number, measure: number) => {
      const from = { pageNumber, index, measure };
      // Começa pela primeira passada ainda sem salto neste compasso.
      const used = new Set(
        jumps.filter((jump) => samePosition(jump.from, from)).map((jump) => jump.pass),
      );
      let pass = 1;
      while (used.has(pass)) pass += 1;
      setJumpPick({ from, pass });
    },
    picking: jumpPick !== null,
    pick: (index: number, measure: number) => finishJumpPick({ pageNumber, index, measure }),
    remove: (key: string) => edit.removeJumps((jump) => jumpKey(jump) === key),
  });

  // --- Itens do Sumário criados pelo ajuste ---

  const addTocEntry = tocStore
    ? (pageNumber: number, index: number, label: string) => {
        const band = systemBandsFor(pageNumber)?.[index];
        void tocStore
          .create({
            label,
            targetPageNumber: pageNumber,
            targetX: null,
            targetY: band ? band.top : null,
          })
          // null: o armazenamento recusou sem lançar erro.
          .then((created) => {
            if (created === null) throw new Error('create_failed');
          })
          .catch(() => onError?.('Não foi possível criar o item do Sumário.'));
      }
    : undefined;
  const removeTocEntry = tocStore
    ? (id: string) => {
        void tocStore
          .delete(id)
          .catch(() => onError?.('Não foi possível tirar o item do Sumário.'));
      }
    : undefined;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autoScrollSettingsOpen, setAutoScrollSettingsOpen] = useState(false);

  const firstToc = tocEntries.reduce<(typeof tocEntries)[number] | null>(
    (first, entry) =>
      first && first.targetPageNumber <= entry.targetPageNumber ? first : entry,
    null,
  );

  return {
    layout,
    processing,
    /** Onde o Sumário começa. */
    firstTocEntry: firstToc && { label: firstToc.label, pageNumber: firstToc.targetPageNumber },
    edit,
    measureMap,
    barsFor,
    numberOf,

    excerptMeasures: excerptPaper,

    startAt,
    startLabel: startAt ? labelOfStart(startAt) : null,
    /** Só com o metrônomo aberto e parado: fora disso, o toque é da leitura. */
    pickStart: metronomeOpen && !metronome.isPlaying ? pickStart : undefined,
    clearStart: () => {
      setPausedAt(null);
      setStartAt(null);
    },
    passChoice,
    choosePass,
    cancelPassChoice: () => setPassChoice(null),

    autoAdvance,
    toggleAutoAdvance,
    /** Use no lugar do play do metrônomo: começa já no andamento da partitura. */
    togglePlay,
    metronomePlaying: metronome.isPlaying,
    leadBeats,
    setLeadBeats: onLeadBeatsChange,
    highlightPlaying,
    setHighlightPlaying: onHighlightPlayingChange,
    pauseBehavior,
    setPauseBehavior: onPauseBehaviorChange,

    /** Saltos que dá para seguir à mão (nenhum leva a uma página bloqueada). */
    reachableJumps: jumps.filter(
      (jump) => jump.to === 'end' || !lockedPages.has(jump.to.pageNumber),
    ),
    jumpTo,
    landing,
    jumpPick,
    setJumpPickPass: (pass: number) =>
      setJumpPick((current) => (current ? { ...current, pass } : current)),
    finishJumpPick,
    cancelJumpPick: () => setJumpPick(null),
    jumpsEditing,

    addTocEntry,
    removeTocEntry,

    settingsOpen,
    setSettingsOpen,
    autoScrollSettingsOpen,
    setAutoScrollSettingsOpen,
  };
}

export type MeasureReadingController = ReturnType<typeof useMeasureReading>;
