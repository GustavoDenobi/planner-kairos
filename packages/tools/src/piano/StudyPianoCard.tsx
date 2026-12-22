import { memo, useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { IconChevronLeft, IconChevronRight, IconPiano } from '@kairos/ui/icons';
import {
  PIANO_FIRST_MIDI,
  PIANO_KEYS,
  PIANO_LAST_MIDI,
  PIANO_MIDDLE_C_MIDI,
  PIANO_WHITE_KEY_COUNT,
  type PianoKeyInfo,
} from './piano-keys';
import { usePiano } from './usePiano';

const WHITE_KEY_WIDTH = 48;
const BLACK_KEY_WIDTH = 34;
const OCTAVE_WIDTH = WHITE_KEY_WIDTH * 7;

const SCROLL_BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-border/60 text-text hover:bg-border';

type PianoKeyProps = {
  info: PianoKeyInfo;
  active: boolean;
  focusable: boolean;
  onPress: (midi: number) => void;
  onRelease: (midi: number) => void;
  onCancel: (midi: number) => void;
  onFocusKey: (midi: number) => void;
};

const PianoKey = memo(function PianoKey({
  info,
  active,
  focusable,
  onPress,
  onRelease,
  onCancel,
  onFocusKey,
}: PianoKeyProps) {
  const { midi, isBlack, whiteIndex } = info;
  const color = active
    ? 'border-primary bg-primary text-white'
    : isBlack
      ? 'border-neutral-900 bg-neutral-900 text-white'
      : 'border-neutral-300 bg-white text-neutral-900';

  return (
    <button
      type="button"
      data-midi={midi}
      tabIndex={focusable ? 0 : -1}
      aria-label={info.label}
      aria-pressed={active}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        // O mouse pode sair da tecla antes de soltar; no toque a captura já é automática.
        if (event.pointerType === 'mouse') {
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        onPress(midi);
      }}
      onPointerUp={() => onRelease(midi)}
      onPointerCancel={() => onCancel(midi)}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) onPress(midi);
      }}
      onKeyUp={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onRelease(midi);
      }}
      onFocus={() => onFocusKey(midi)}
      onBlur={() => onRelease(midi)}
      style={{
        left: whiteIndex * WHITE_KEY_WIDTH - (isBlack ? BLACK_KEY_WIDTH / 2 : 0),
        width: isBlack ? BLACK_KEY_WIDTH : WHITE_KEY_WIDTH,
        // Arrastar rola o teclado ou a página; toques rápidos não dão zoom.
        touchAction: 'manipulation',
        WebkitTouchCallout: 'none',
      }}
      className={`absolute top-0 flex select-none flex-col items-center justify-end rounded-b-md border pb-2 leading-tight outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
        isBlack ? 'z-10 h-[62%] shadow-md' : 'h-full'
      } ${color}`}
    >
      <span className={isBlack ? 'text-[11px] font-medium' : 'text-sm font-semibold'}>
        {info.solfege}
      </span>
      <span className={isBlack ? 'text-[10px]' : 'text-xs'}>{info.cipher}</span>
    </button>
  );
});

type StudyPianoCardProps = {
  userId: string | null;
};

export function StudyPianoCard({ userId }: StudyPianoCardProps) {
  const { sounding, pedal, togglePedal, press, release, cancel } = usePiano({ userId });
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [focusMidi, setFocusMidi] = useState(PIANO_MIDDLE_C_MIDI);

  // Abre na região central, com o Dó 4 à vista, e não nas notas mais graves.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const middleC = PIANO_KEYS.find((key) => key.midi === PIANO_MIDDLE_C_MIDI);
    if (!scroller || !middleC) return;
    const spare = Math.max(0, scroller.clientWidth - OCTAVE_WIDTH);
    scroller.scrollLeft = middleC.whiteIndex * WHITE_KEY_WIDTH - spare / 2;
  }, []);

  const scrollOctave = (direction: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: direction * OCTAVE_WIDTH, behavior: 'smooth' });
  };

  const handleArrows = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const midi = Number((event.target as HTMLElement).dataset.midi);
    if (!step || !midi) return;
    event.preventDefault();
    const next = Math.min(PIANO_LAST_MIDI, Math.max(PIANO_FIRST_MIDI, midi + step));
    event.currentTarget.querySelector<HTMLElement>(`[data-midi="${next}"]`)?.focus();
  }, []);

  return (
    <section
      aria-labelledby="study-piano-heading"
      className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2">
          <h2
            id="study-piano-heading"
            className="flex items-center gap-2 text-base font-semibold text-text"
          >
            <IconPiano className="h-5 w-5 shrink-0" aria-hidden />
            Piano
          </h2>
          <FieldHelp label="Piano">
            Com o pedal ligado, a nota continua soando até você tocar na mesma tecla de novo.
            Desligar o pedal solta todas as notas. A afinação segue a referência do Lá escolhida
            no afinador.
          </FieldHelp>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollOctave(-1)}
            aria-label="Ir uma oitava para o grave"
            title="Ir uma oitava para o grave"
            className={SCROLL_BUTTON}
          >
            <IconChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => scrollOctave(1)}
            aria-label="Ir uma oitava para o agudo"
            title="Ir uma oitava para o agudo"
            className={SCROLL_BUTTON}
          >
            <IconChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={pedal}
            aria-label="Pedal"
            onClick={togglePedal}
            className={`inline-flex h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium ${
              pedal ? 'bg-primary text-white' : 'bg-border/60 text-text hover:bg-border'
            }`}
          >
            <span
              aria-hidden
              className={`h-2.5 w-2.5 rounded-full ${pedal ? 'bg-white' : 'bg-muted'}`}
            />
            Pedal
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="mt-4 overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-lg pb-2"
      >
        <div
          role="group"
          aria-label="Teclado do piano"
          onKeyDown={handleArrows}
          className="relative h-52"
          style={{ width: PIANO_WHITE_KEY_COUNT * WHITE_KEY_WIDTH }}
        >
          {PIANO_KEYS.map((info) => (
            <PianoKey
              key={info.midi}
              info={info}
              active={sounding.has(info.midi)}
              focusable={info.midi === focusMidi}
              onPress={press}
              onRelease={release}
              onCancel={cancel}
              onFocusKey={setFocusMidi}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
