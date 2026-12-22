import { useMemo } from "react";
import type { AnnotationToolPreferencesAdapter } from "@kairos/reader/annotations";
import type { ScoreReaderPreferencesAdapter } from "@kairos/reader/ui";
import {
  loadAnnotationToolPreferences,
  loadPdfReaderPreferences,
  saveAnnotationToolPreferences,
  savePdfReaderPreferences,
} from "@/ui/features/repertoire/pdf-reader-preference-storage";

/** Liga o leitor às preferências guardadas por usuário; sem usuário, nada é salvo. */
export function useReaderPreferenceAdapters(userId: string | null) {
  const preferences = useMemo<ScoreReaderPreferencesAdapter | null>(
    () =>
      userId
        ? {
            load: () => {
              const stored = loadPdfReaderPreferences(userId);
              return {
                colorMode: stored.colorMode ?? "light",
                navigation: stored.navigation,
                detectContent: stored.detectContent !== false,
                lineByLine: stored.lineByLine === true,
                lineStep: stored.lineStep ?? 1,
              };
            },
            save: (patch) => {
              const current = loadPdfReaderPreferences(userId);
              savePdfReaderPreferences(userId, {
                ...current,
                ...patch,
                inverted: patch.colorMode
                  ? patch.colorMode === "dark"
                  : current.inverted,
              });
            },
          }
        : null,
    [userId],
  );
  const toolPreferences = useMemo<AnnotationToolPreferencesAdapter | null>(
    () =>
      userId
        ? {
            load: () => loadAnnotationToolPreferences(userId),
            save: (patch) => {
              saveAnnotationToolPreferences(userId, patch);
              return loadAnnotationToolPreferences(userId);
            },
          }
        : null,
    [userId],
  );
  return { preferences, toolPreferences };
}
