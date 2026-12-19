import { useMemo, useState } from 'react';
import type { AnnotationStore } from '@kairos/reader/annotations';
import type { ScoreAnnotation } from '@kairos/reader/format';
import type { AnnotationInput, Repertoire } from '../data/repertoire';

/** Anotações da partitura aberta, gravadas no banco e espelhadas na tela. */
export function useScoreAnnotations(
  repertoire: Repertoire,
  fileId: string,
  initial: ScoreAnnotation[],
) {
  const [annotations, setAnnotations] = useState(initial);

  const store = useMemo<AnnotationStore<ScoreAnnotation, AnnotationInput>>(
    () => ({
      createMany: async (inputs) => {
        const created = await repertoire.createAnnotations(fileId, inputs);
        setAnnotations((current) => [...current, ...created]);
        return created;
      },
      update: async (id, input) => {
        const updated = await repertoire.updateAnnotation(id, input);
        if (updated) {
          setAnnotations((current) => current.map((item) => (item.id === id ? updated : item)));
        }
        return updated;
      },
      delete: async (id) => {
        await repertoire.removeAnnotation(id);
        setAnnotations((current) => current.filter((item) => item.id !== id));
      },
    }),
    [fileId, repertoire],
  );

  return { annotations, store };
}
