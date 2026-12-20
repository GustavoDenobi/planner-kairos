import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { whenConnectionSettled } from '@/application/offline/connection';
import { createAppServices, setupNativeApp } from '@/composition';
import { App } from '@/ui/app/App';
import { AppBootstrap } from '@/ui/app/AppBootstrap';
import { Providers } from '@/ui/app/providers';
// Fontes servidas pelo próprio bundle (funcionam offline e no app nativo).
import '@fontsource/caveat/latin-400.css';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/ubuntu/latin-700.css';
import '@/ui/theme/globals.css';
import { ensureSmuflFontLoaded } from '@kairos/reader/fonts';

void ensureSmuflFontLoaded();

setupNativeApp();

const services = createAppServices();

/** Com rede boa o ping responde antes disso e o app já abre conectado, sem trocar a tela depois. */
const CONNECTION_GRACE_MS = 500;

void whenConnectionSettled(CONNECTION_GRACE_MS).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers services={services}>
        <AppBootstrap>
          <App />
        </AppBootstrap>
      </Providers>
    </StrictMode>,
  );
});
