import { useEffect, type ReactNode } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { FileDeliveryContext } from '@kairos/tools/file-delivery';
import { ToolPreferencesContext } from '@kairos/tools/preferences';
import { StudyRecordingSessionProvider } from '@kairos/tools/StudyRecordingSessionProvider';
import { LoadingBarProvider } from '@kairos/ui/LoadingBarProvider';
import { ThemeContext } from '@kairos/ui/themeContext';
import { UiScaleProvider } from '@kairos/ui/UiScaleProvider';
import { useThemeState } from '@kairos/ui/useThemeState';
import { VisualViewportSync } from '@kairos/ui/VisualViewportSync';
import type { Library } from '../data/library';
import { LOCAL_USER_ID } from '../data/recordings';
import { fileDelivery } from '../platform/file-delivery';
import { LibraryContext } from './library-context';
import { toolPreferences } from './preferences';

function ThemeProvider({ children }: { children: ReactNode }) {
  const value = useThemeState();
  const { theme } = value;

  // Relógio e bateria do sistema legíveis sobre o fundo do app.
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void SystemBars.setStyle({
        style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
      });
    }
  }, [theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function Providers({ library, children }: { library: Library; children: ReactNode }) {
  return (
    <LibraryContext.Provider value={library}>
      <LoadingBarProvider>
        <ThemeProvider>
          <UiScaleProvider>
            <VisualViewportSync />
            <FileDeliveryContext.Provider value={fileDelivery}>
              <ToolPreferencesContext.Provider value={toolPreferences}>
                <StudyRecordingSessionProvider store={library.recordings} userId={LOCAL_USER_ID}>
                  {children}
                </StudyRecordingSessionProvider>
              </ToolPreferencesContext.Provider>
            </FileDeliveryContext.Provider>
          </UiScaleProvider>
        </ThemeProvider>
      </LoadingBarProvider>
    </LibraryContext.Provider>
  );
}
