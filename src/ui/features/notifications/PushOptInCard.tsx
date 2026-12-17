import { useEffect, useState } from 'react';
import type { PushDeviceState } from '@/application/notifications';
import { useDevice, useNotifications } from '@/ui/app/AppServicesContext';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { IconBell } from '@/ui/components/icons';

const primaryButton =
  'shrink-0 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton =
  'shrink-0 rounded-lg bg-bg px-3 py-2 text-sm font-medium text-text hover:bg-border/60 disabled:cursor-not-allowed disabled:opacity-50';

function stateCopy(state: PushDeviceState, isNative: boolean): { title: string; help: string } {
  switch (state) {
    case 'on':
      return {
        title: 'Avisos ativados neste aparelho',
        help: 'Entregas de tarefas e alunos novos aparecem como notificação, mesmo com o app fechado. Para parar, toque em Desativar. Ao sair da conta, este aparelho deixa de receber.',
      };
    case 'off':
      return {
        title: 'Receber avisos neste aparelho',
        help: 'Mostra uma notificação quando um aluno entrega uma tarefa ou entra num grupo seu, mesmo com o app fechado. Na tela bloqueada não aparece nome de aluno.',
      };
    case 'denied':
      return {
        title: 'Notificações bloqueadas neste navegador',
        help: 'Para liberar: toque no cadeado ao lado do endereço do site, abra Notificações e escolha Permitir. Depois recarregue a página.',
      };
    case 'needs_install':
      return {
        title: 'No iPhone, os avisos chegam só com o app na tela de início',
        help: 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. Abra o app por esse ícone e ative os avisos aqui.',
      };
    case 'unsupported':
      return isNative
        ? {
            title: 'Notificações no app da loja chegam em breve',
            help: 'Por enquanto, os avisos aparecem aqui e no sino. As notificações no celular já funcionam pelo navegador e pelo app instalado a partir do site.',
          }
        : {
            title: 'Este navegador não recebe notificações',
            help: 'Use o Chrome, o Edge ou o Firefox atualizados, ou instale o app a partir do site. Os avisos continuam aparecendo aqui e no sino.',
          };
  }
}

/** Ativar/desativar o push neste aparelho. Sempre visível, com o estado atual. */
export function PushOptInCard() {
  const notifications = useNotifications();
  const device = useDevice();
  const [state, setState] = useState<PushDeviceState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void notifications.pushState().then((result) => {
      if (active) {
        setState(result.ok ? result.value : 'unsupported');
      }
    });
    return () => {
      active = false;
    };
  }, [notifications]);

  if (state === null) {
    return null;
  }

  async function run(action: 'enable' | 'disable') {
    setBusy(true);
    setFailed(false);
    const result =
      action === 'enable' ? await notifications.enablePush() : await notifications.disablePush();
    setBusy(false);
    if (result.ok) {
      setState(result.value);
    } else {
      setFailed(true);
    }
  }

  const { title, help } = stateCopy(state, device.isNative);

  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          state === 'on' ? 'bg-primary/10 text-primary' : 'bg-bg text-muted'
        }`}
      >
        <IconBell className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-medium text-text">{title}</p>
          <FieldHelp label="Notificações neste aparelho">{help}</FieldHelp>
        </div>
        {failed ? (
          <p className="mt-0.5 text-xs text-red-600 dark:text-red-400">
            Não foi possível {state === 'on' ? 'desativar' : 'ativar'}. Tente de novo.
          </p>
        ) : null}
      </div>
      {state === 'off' ? (
        <button
          type="button"
          onClick={() => void run('enable')}
          disabled={busy}
          className={primaryButton}
        >
          {busy ? 'Ativando…' : 'Ativar'}
        </button>
      ) : null}
      {state === 'on' ? (
        <button
          type="button"
          onClick={() => void run('disable')}
          disabled={busy}
          className={secondaryButton}
        >
          {busy ? 'Desativando…' : 'Desativar'}
        </button>
      ) : null}
    </div>
  );
}
