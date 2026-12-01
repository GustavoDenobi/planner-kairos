import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DeleteOwnAccountFailure } from '@/application/identity/delete-own-account';
import {
  ACCOUNT_DELETION_CONFIRMATION_WORD,
  isAccountDeletionConfirmed,
} from '@/domain/identity';
import { useIdentity, useOffline } from '@/ui/app/AppServicesContext';
import { Modal } from '@/ui/components/Modal';
import { IconAlertTriangle, IconTrash } from '@/ui/components/icons';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';

import { ACCOUNT_SUPPORT_EMAIL } from './account-support';

function failureMessage(failure: DeleteOwnAccountFailure): string {
  switch (failure.error) {
    case 'sole_owner': {
      const names = failure.organizations?.join(', ');
      return (
        `Você é o único proprietário de ${names ? `“${names}”` : 'uma organização'}. ` +
        `Para não deixar a organização sem responsável, escreva para ${ACCOUNT_SUPPORT_EMAIL} ` +
        'pedindo a transferência da propriedade ou o encerramento da organização antes de excluir a conta.'
      );
    }
    case 'platform_admin':
      return 'Contas de administração da plataforma não podem ser excluídas por aqui. Peça a remoção do acesso de administrador primeiro.';
    case 'invalid_confirmation':
      return `Digite ${ACCOUNT_DELETION_CONFIRMATION_WORD} para confirmar.`;
    case 'rate_limited':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
    case 'not_authenticated':
      return 'Sua sessão expirou. Entre novamente e repita a exclusão.';
    default:
      return 'Não foi possível excluir a conta agora. Tente de novo em instantes.';
  }
}

export function DeleteAccountSection() {
  const identity = useIdentity();
  const offline = useOffline();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmed = isAccountDeletionConfirmed(confirmation);

  function openModal() {
    setConfirmation('');
    setError(null);
    setOpen(true);
  }

  function closeModal() {
    if (!isDeleting) {
      setOpen(false);
    }
  }

  async function handleDelete() {
    if (!confirmed || isDeleting) {
      return;
    }

    setIsDeleting(true);
    setError(null);
    const result = await identity.deleteOwnAccount(confirmation);

    if (!result.ok) {
      setIsDeleting(false);
      setError(failureMessage(result.error));
      return;
    }

    try {
      await offline.clearAllOfflineData();
    } catch {
      // A conta já foi excluída; dados locais restantes são descartados no próximo login.
    }
    navigate('/login', { replace: true, state: { accountDeleted: true } });
  }

  return (
    <section
      aria-labelledby="delete-account-title"
      className="rounded-xl border border-red-200 bg-surface p-4 shadow-sm sm:p-6 dark:border-red-900/60"
    >
      <h2 id="delete-account-title" className="font-semibold text-red-600">
        Excluir conta
      </h2>
      <div className="mt-2 space-y-2 text-sm text-muted">
        <p>
          A exclusão é <strong className="font-medium text-text">permanente</strong>. Serão
          apagados seu login, seu perfil, seus vínculos com organizações, suas anotações pessoais e
          suas playlists de leitura.
        </p>
        <p>
          Os dados das organizações (agenda, repertório e cadastro de músicos) continuam com cada
          organização. Seu cadastro de músico deixa de estar ligado a esta conta.
        </p>
      </div>

      {!online && (
        <p className="mt-3 rounded-lg bg-bg px-3 py-2 text-sm text-muted">
          Conecte-se à internet para excluir a conta.
        </p>
      )}

      <button
        type="button"
        onClick={openModal}
        disabled={!online}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        <IconTrash className="h-4 w-4" />
        Excluir minha conta
      </button>

      <p className="mt-3 text-xs text-muted">
        Mais detalhes em{' '}
        <Link to="/excluir-conta" className="text-primary hover:underline">
          como excluir sua conta
        </Link>
        .
      </p>

      <Modal open={open} onClose={closeModal} title="Excluir minha conta" closable={!isDeleting}>
        <form
          className="flex flex-col gap-4 overflow-y-auto"
          onSubmit={(event) => {
            event.preventDefault();
            void handleDelete();
          }}
        >
          <div className="flex gap-3 rounded-lg bg-red-600/10 p-3 text-sm text-text">
            <IconAlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
            <p>
              Esta ação não pode ser desfeita. Você será desconectado e os dados salvos para uso
              offline neste aparelho serão apagados.
            </p>
          </div>

          <label className="flex flex-col gap-1 text-sm text-text">
            <span>
              Digite <strong>{ACCOUNT_DELETION_CONFIRMATION_WORD}</strong> para confirmar
            </span>
            <input
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={isDeleting}
              placeholder={ACCOUNT_DELETION_CONFIRMATION_WORD}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-primary"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-red-600/10 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeModal}
              disabled={isDeleting}
              className="rounded-lg bg-bg px-4 py-2 text-sm font-medium text-text hover:opacity-90 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!confirmed || isDeleting || !online}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isDeleting ? 'Excluindo…' : 'Excluir conta permanentemente'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
