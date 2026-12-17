import { IconDownload } from '@/ui/components/icons';
import { PWA_UPDATE_TARGET_ATTR, usePwaUpdate, usePwaUpdatePending } from '@/ui/features/pwa/PwaUpdateContext';

const LABEL = 'Nova versão disponível';
const ACTION = 'Toque para atualizar';
const targetAttr = { [PWA_UPDATE_TARGET_ATTR]: '' };

/** Item no menu lateral (expandido ou recolhido) enquanto a atualização está adiada. */
export function PwaUpdateSidebarButton({ variant }: { variant: 'expanded' | 'collapsed' }) {
  const pending = usePwaUpdatePending();
  const { update } = usePwaUpdate();

  if (!pending) {
    return null;
  }

  if (variant === 'collapsed') {
    return (
      <button
        type="button"
        onClick={update}
        {...targetAttr}
        className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-white hover:opacity-90"
        title={`${LABEL} — atualizar`}
        aria-label={`${LABEL} — atualizar`}
      >
        <IconDownload className="h-5 w-5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={update}
      {...targetAttr}
      className="mt-2 flex w-full items-center gap-3 rounded-lg bg-primary px-3 py-2 text-left text-sm font-medium text-white hover:opacity-90"
    >
      <IconDownload className="h-5 w-5 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate">{LABEL}</span>
        <span className="block truncate text-xs font-normal opacity-90">Clique para atualizar</span>
      </span>
    </button>
  );
}

/** Banner sobre a barra de navegação no celular enquanto a atualização está adiada. */
export function PwaUpdateMobileBanner() {
  const pending = usePwaUpdatePending();
  const { update } = usePwaUpdate();

  if (!pending) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={update}
      {...targetAttr}
      aria-label={`${LABEL}. ${ACTION}.`}
      className="fixed inset-x-0 z-[15] flex h-8 items-center justify-center gap-2 bg-primary px-4 text-white md:hidden"
      style={{
        bottom: 'var(--app-bottom-nav-offset)',
        paddingLeft: 'max(1rem, var(--safe-area-left))',
        paddingRight: 'max(1rem, var(--safe-area-right))',
      }}
    >
      <IconDownload className="h-4 w-4 shrink-0" />
      <span className="truncate text-xs font-medium">
        {ACTION}
      </span>
    </button>
  );
}
