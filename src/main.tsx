import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppServices } from '@/composition';
import { App } from '@/ui/app/App';
import { AppBootstrap } from '@/ui/app/AppBootstrap';
import { Providers } from '@/ui/app/providers';
// Fontes servidas pelo próprio bundle (funcionam offline e no app nativo).
import '@fontsource/caveat/latin-400.css';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/ubuntu/latin-700.css';
import '@/ui/theme/globals.css';
import { ensureSmuflFontLoaded } from '@/ui/features/repertoire/smufl-font-loader';

void ensureSmuflFontLoaded();

const services = createAppServices();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers services={services}>
      <AppBootstrap>
        <App />
      </AppBootstrap>
    </Providers>
  </StrictMode>,
);
