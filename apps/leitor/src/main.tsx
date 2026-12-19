import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/caveat/latin-400.css';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/ubuntu/latin-700.css';
import { ensureSmuflFontLoaded } from '@kairos/reader/fonts';
import { configurePdfjsAssets } from '@kairos/reader/render';
import { App } from './app/App';
import { Providers } from './app/Providers';
import { openLibrary } from './data/library';
import './globals.css';

void ensureSmuflFontLoaded();
configurePdfjsAssets(`${import.meta.env.BASE_URL}pdfjs/`);

const root = createRoot(document.getElementById('root')!);

openLibrary().then(
  (library) => {
    root.render(
      <StrictMode>
        <Providers library={library}>
          <App />
        </Providers>
      </StrictMode>,
    );
  },
  (error: unknown) => {
    console.error('Falha ao abrir o acervo', error);
    root.render(
      <div className="flex h-dvh items-center justify-center bg-bg p-6 text-center">
        <div className="max-w-sm space-y-4">
          <h1 className="text-lg font-semibold text-text">Não foi possível abrir seu acervo</h1>
          <p className="text-sm text-muted">Verifique se há espaço livre e tente de novo.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
          >
            Tentar de novo
          </button>
        </div>
      </div>,
    );
  },
);
