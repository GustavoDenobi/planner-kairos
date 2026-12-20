import { Link } from 'react-router-dom';
import { AppMark } from '../app/AppMark';
import { secondaryButtonClass } from './form-classes';

export function AboutCard() {
  return (
    <section
      aria-labelledby="about-heading"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex min-w-0 items-center gap-3">
        <AppMark />
        <div className="min-w-0">
          <h2 id="about-heading" className="text-base font-semibold text-text">
            Leitor Musical
          </h2>
          <p className="text-sm text-muted">Versão {__APP_VERSION__} · d9 Digital</p>
        </div>
      </div>
      <Link to="/privacidade" className={secondaryButtonClass}>
        Política de Privacidade
      </Link>
    </section>
  );
}
