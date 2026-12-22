import type { ScoreAnnotation } from '../format';
import {
  AutoScrollHelp,
  ReaderSwitch,
  SystemBandsEditor,
  type ScoreReaderController,
} from '../ui';
import { AutoAdvanceProgress } from './AutoAdvanceProgress';
import { AutoScrollSettingsModal } from './AutoScrollSettingsModal';
import { ExcerptLayer } from './ExcerptLayer';
import { JumpButtons } from './JumpButtons';
import { JumpPickBar } from './JumpPickBar';
import { LineReadingSettingsModal } from './LineReadingSettingsModal';
import { MeasureLayer } from './MeasureLayer';
import { PassChoiceModal } from './PassChoiceModal';
import { SystemProcessingDialogs } from './SystemProcessingDialogs';
import type { MeasureReadingController } from './useMeasureReading';

type MeasuresProps = { measures: MeasureReadingController };
type ReaderProps<T extends ScoreAnnotation> = MeasuresProps & { reader: ScoreReaderController<T> };

/** No topo de cada página durante o ajuste (slot `pageHeader`). */
export function MeasurePageHeader({
  measures,
  pageNumber,
}: MeasuresProps & { pageNumber: number }) {
  const { processing } = measures;
  const ignored = processing.ignoredPages.includes(pageNumber);
  return (
    <button
      type="button"
      onClick={() => processing.reprocessPage(pageNumber)}
      title="Procurar as linhas e os compassos só nesta página"
      className={`h-8 rounded-full px-3 text-xs font-medium text-white shadow-md hover:opacity-90 ${
        ignored ? 'bg-amber-600' : 'bg-blue-800'
      }`}
    >
      {ignored ? `Página ${pageNumber} ignorada · Processar` : `Reprocessar página ${pageNumber}`}
    </button>
  );
}

/**
 * Compassos por cima de uma página (slot `pageOverlay`): o ajuste, ou o
 * destaque do que toca e os botões de salto. Durante o ajuste
 * (`reader.editingLines`), não ponha mais nada por cima da página.
 */
export function MeasurePageOverlay<T extends ScoreAnnotation>({
  measures,
  reader,
  pageNumber,
}: ReaderProps<T> & { pageNumber: number }) {
  const { layout, edit, autoAdvance, addTocEntry } = measures;
  const bands = reader.systemBandsFor(pageNumber) ?? [];
  const systems = measures.measureMap.get(pageNumber);

  if (reader.editingLines) {
    const { processing } = measures;
    if (processing.ignoredPages.includes(pageNumber)) {
      return (
        <div
          title="Página ignorada"
          className="pointer-events-none absolute inset-0 z-20 bg-black/15"
        />
      );
    }
    return (
      <SystemBandsEditor
        bands={bands}
        isManual={layout.boundariesByPage.has(pageNumber)}
        onChange={(values) => edit.setPageBoundaries(pageNumber, values)}
        onReset={() => edit.setPageBoundaries(pageNumber, null)}
        onIgnorePage={() => processing.ignorePage(pageNumber)}
        measures={systems}
        barsFor={(index) => measures.barsFor(pageNumber, index, bands[index])}
        onBarsChange={(index, bars) => edit.setBars(pageNumber, index, bars)}
        onMeasureChange={(index, measure, change) =>
          edit.setMeasureChange(pageNumber, index, measure, change)
        }
        jumps={measures.jumpsEditing(pageNumber)}
        onAddTocEntry={
          addTocEntry ? (index, label) => addTocEntry(pageNumber, index, label) : undefined
        }
        onRemoveTocEntry={measures.removeTocEntry}
      />
    );
  }
  return (
    <>
      <ExcerptLayer
        pageNumber={pageNumber}
        bands={bands}
        systems={systems}
        measures={measures.excerptMeasures}
        dark={reader.colorMode === 'dark'}
      />
      {reader.lineMode && autoAdvance.enabled ? (
        <MeasureLayer
          pageNumber={pageNumber}
          bands={bands}
          systems={systems}
          current={autoAdvance.current}
          highlightPlaying={measures.highlightPlaying}
          startAt={measures.startAt}
          onPickStart={measures.pickStart}
          dark={reader.colorMode === 'dark'}
        />
      ) : null}
      {reader.lineModeOn ? (
        <JumpButtons
          pageNumber={pageNumber}
          bands={bands}
          systems={systems}
          jumps={measures.reachableJumps}
          numberOf={measures.numberOf}
          onJump={measures.jumpTo}
          landing={measures.landing}
        />
      ) : null}
    </>
  );
}

/** Rolagem automática, dentro da barra do metrônomo (`extra`): ligar, entender e configurar. */
export function MeasureMetronomeControls({ measures }: MeasuresProps) {
  const { autoAdvance, startLabel } = measures;
  return (
    <>
      <ReaderSwitch
        checked={autoAdvance.enabled}
        onToggle={measures.toggleAutoAdvance}
        help={<AutoScrollHelp />}
        settings={{
          label: 'Configurar a rolagem automática',
          onOpen: () => measures.setAutoScrollSettingsOpen(true),
        }}
      >
        Rolagem automática
      </ReaderSwitch>
      {autoAdvance.enabled && !measures.metronomePlaying && startLabel !== null ? (
        <button
          type="button"
          onClick={measures.clearStart}
          title="Voltar a começar do início da peça"
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-border/60 px-3 text-sm text-text hover:bg-border"
        >
          Do compasso {startLabel} ×
        </button>
      ) : null}
    </>
  );
}

/** Progresso da linha, colado na barra do metrônomo (`bottomEdge`). */
export function MeasureAdvanceProgress({ measures }: MeasuresProps) {
  return measures.autoAdvance.active ? (
    <AutoAdvanceProgress progress={measures.autoAdvance.progress} />
  ) : null;
}

/** Janelas e avisos dos compassos (filhos do `ScoreReader`). */
export function MeasurePanels<T extends ScoreAnnotation>({
  measures,
  reader,
  whoCanProcess,
}: ReaderProps<T> & { whoCanProcess?: string }) {
  const { jumpPick } = measures;
  return (
    <>
      {jumpPick ? (
        <JumpPickBar
          fromNumber={measures.numberOf(jumpPick.from) ?? null}
          pass={jumpPick.pass}
          onPass={measures.setJumpPickPass}
          onEnd={() => measures.finishJumpPick('end')}
          onCancel={measures.cancelJumpPick}
        />
      ) : null}
      <SystemProcessingDialogs
        processing={measures.processing}
        pdf={reader.pdf}
        firstTocEntry={measures.firstTocEntry}
        numPages={reader.numPages}
        whoCanProcess={whoCanProcess}
      />
      <PassChoiceModal
        choice={measures.passChoice}
        onClose={measures.cancelPassChoice}
        onChoose={measures.choosePass}
      />
      <AutoScrollSettingsModal
        open={measures.autoScrollSettingsOpen}
        onClose={() => measures.setAutoScrollSettingsOpen(false)}
        leadBeats={measures.leadBeats}
        onLeadBeats={measures.setLeadBeats}
        highlightPlaying={measures.highlightPlaying}
        onHighlightPlaying={measures.setHighlightPlaying}
        pauseBehavior={measures.pauseBehavior}
        onPauseBehavior={measures.setPauseBehavior}
      />
      <LineReadingSettingsModal
        open={measures.settingsOpen}
        onClose={() => measures.setSettingsOpen(false)}
        lineStep={reader.lineStep}
        onLineStep={reader.setLineStep}
        onReprocess={
          reader.canEditLines && reader.systemsReady
            ? () => {
                measures.setSettingsOpen(false);
                measures.processing.reprocessFile();
              }
            : undefined
        }
      />
    </>
  );
}
