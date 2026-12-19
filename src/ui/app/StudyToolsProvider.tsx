import type { ReactNode } from 'react';
import { ToolPreferencesContext, type ToolPreferencesStore } from '@kairos/tools/preferences';
import { StudyRecordingSessionProvider } from '@kairos/tools/StudyRecordingSessionProvider';
import { useStudyRecordingsStore } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import {
  loadMetronomePreferences,
  loadTunerTransposePreferences,
  saveMetronomePreferences,
  saveTunerTransposePreferences,
} from '@/ui/features/repertoire/pdf-reader-preference-storage';

/** Os ajustes das ferramentas ficam junto das preferências do leitor, por usuário. */
const toolPreferences: ToolPreferencesStore = {
  loadMetronome: loadMetronomePreferences,
  saveMetronome: saveMetronomePreferences,
  loadTuner: loadTunerTransposePreferences,
  saveTuner: saveTunerTransposePreferences,
};

/** Liga as ferramentas de estudo (`@kairos/tools`) ao usuário e ao armazenamento do Planner. */
export function StudyToolsProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const store = useStudyRecordingsStore();

  return (
    <ToolPreferencesContext.Provider value={toolPreferences}>
      <StudyRecordingSessionProvider store={store} userId={userId}>
        {children}
      </StudyRecordingSessionProvider>
    </ToolPreferencesContext.Provider>
  );
}
