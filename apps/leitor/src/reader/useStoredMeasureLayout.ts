import { useCallback } from 'react';
import {
  useAutoSavedMeasureLayout,
  type MeasureLayout,
  type MeasureLayoutStore,
  type SaveMeasureLayout,
} from '@kairos/reader/measures';
import { useLibrary } from '../app/library-context';

/** Compassos da partitura aberta, gravados sozinhos no banco do aparelho. */
export function useStoredMeasureLayout(
  fileId: string,
  initial: MeasureLayout,
  delayMs: number,
  onError: (message: string) => void,
): MeasureLayoutStore {
  const { measureLayouts } = useLibrary();
  const save = useCallback<SaveMeasureLayout>(
    async (_previous, next) => {
      try {
        await measureLayouts.save(fileId, next);
        return null;
      } catch (error) {
        console.error('Falha ao gravar os compassos', error);
        return {
          message: 'Não foi possível salvar os compassos. Eles valem só até fechar a partitura.',
          restored: null,
        };
      }
    },
    [fileId, measureLayouts],
  );
  return useAutoSavedMeasureLayout({ initial, save, delayMs, onError });
}
