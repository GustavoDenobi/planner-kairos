import { formatCipherLetter, pitchClassSolfege } from '../tuner/tuner-pitch-display';

/** Piano de 88 teclas: do Lá 0 ao Dó 8, em números MIDI. */
export const PIANO_FIRST_MIDI = 21;
export const PIANO_LAST_MIDI = 108;
export const PIANO_MIDDLE_C_MIDI = 60;

const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export type PianoKeyInfo = {
  midi: number;
  isBlack: boolean;
  /** Quantas teclas brancas vêm antes desta: define a posição no teclado. */
  whiteIndex: number;
  solfege: string;
  /** Cifra com a oitava, como no afinador: Lá do diapasão = A4. */
  cipher: string;
  label: string;
};

function buildPianoKeys(): PianoKeyInfo[] {
  const keys: PianoKeyInfo[] = [];
  let whiteIndex = 0;
  for (let midi = PIANO_FIRST_MIDI; midi <= PIANO_LAST_MIDI; midi += 1) {
    const name = PITCH_CLASSES[midi % 12] ?? 'C';
    const octave = Math.floor(midi / 12) - 1;
    const isBlack = name.includes('#');
    const solfege = pitchClassSolfege(name);
    keys.push({
      midi,
      isBlack,
      whiteIndex,
      solfege,
      cipher: `${formatCipherLetter(name)}${octave}`,
      label: `${solfege} ${octave}`,
    });
    if (!isBlack) {
      whiteIndex += 1;
    }
  }
  return keys;
}

export const PIANO_KEYS = buildPianoKeys();
export const PIANO_WHITE_KEY_COUNT = PIANO_KEYS.filter((key) => !key.isBlack).length;

export function pianoKeyFrequency(midi: number, referenceA4Hz: number): number {
  return referenceA4Hz * 2 ** ((midi - 69) / 12);
}
