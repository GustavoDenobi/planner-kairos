import {
  DEFAULT_ANNOTATION_TOOL_PREFERENCES,
  type AnnotationToolPreferences,
  type AnnotationToolPreferencesAdapter,
} from '@kairos/reader/annotations';
import {
  DEFAULT_SCORE_READER_PREFERENCES,
  type ScoreReaderPreferences,
  type ScoreReaderPreferencesAdapter,
} from '@kairos/reader/ui';
import type {
  MetronomePreferences,
  ToolPreferencesStore,
  TunerPreferences,
} from '@kairos/tools/preferences';
import { DEFAULT_TUNER_REFERENCE_A4_HZ } from '@kairos/tools/tuner-reference-a4';

/**
 * Ajustes de tela e das ferramentas. Ficam no armazenamento do navegador
 * embutido: se o sistema o limpar, só se perde a preferência, nunca conteúdo.
 */
function preferenceSection<T extends object>(name: string, defaults: T) {
  const key = `leitor-musical:${name}`;
  const load = (): T => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
      return { ...defaults, ...(stored as Partial<T>) };
    } catch {
      return defaults;
    }
  };
  const save = (patch: Partial<T>): T => {
    const next = { ...load(), ...patch };
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Sem espaço: vale só até fechar o app.
    }
    return next;
  };
  return { load, save };
}

const reader = preferenceSection<ScoreReaderPreferences>(
  'leitor',
  DEFAULT_SCORE_READER_PREFERENCES,
);
const metronome = preferenceSection<MetronomePreferences>('metronomo', {});
const tuner = preferenceSection<TunerPreferences>('afinador', {
  tunerTransposeSemitones: 0,
  tunerTransposePartId: null,
  tunerReferenceA4Hz: DEFAULT_TUNER_REFERENCE_A4_HZ,
});

export const backupPreferences = preferenceSection<{ lastBackupAt: string | null }>('backup', {
  lastBackupAt: null,
});

export const shortcutPreferences = preferenceSection('atalhos', { visible: true });

export const readerPreferences: ScoreReaderPreferencesAdapter = {
  load: reader.load,
  save: (patch) => void reader.save(patch),
};

export const annotationToolPreferences: AnnotationToolPreferencesAdapter =
  preferenceSection<AnnotationToolPreferences>('anotacao', DEFAULT_ANNOTATION_TOOL_PREFERENCES);

export const toolPreferences: ToolPreferencesStore = {
  loadMetronome: () => metronome.load(),
  saveMetronome: (_userId, patch) => void metronome.save(patch),
  loadTuner: () => tuner.load(),
  saveTuner: (_userId, patch) => void tuner.save(patch),
};
