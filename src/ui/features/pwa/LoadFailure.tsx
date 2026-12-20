import { useEffect, useRef } from 'react';
import { useConnectionStatus } from './useOnlineStatus';

type LoadFailureProps = {
  /** O que não carregou, com artigo: "as obras". */
  what: string;
  onRetry: () => void;
};

/** No lugar da lista quando ela não veio: uma falha nunca aparece como "nenhum cadastrado". */
export function LoadFailure({ what, onRetry }: LoadFailureProps) {
  const connection = useConnectionStatus();
  const online = connection === 'online';
  const wasOnlineRef = useRef(online);
  const onRetryRef = useRef(onRetry);

  useEffect(() => {
    onRetryRef.current = onRetry;
  }, [onRetry]);

  // A internet voltou: tenta sozinho.
  useEffect(() => {
    if (online && !wasOnlineRef.current) {
      onRetryRef.current();
    }
    wasOnlineRef.current = online;
  }, [online]);

  return (
    <div
      role="status"
      className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm text-muted"
    >
      {online ? (
        <>
          <p>Não foi possível carregar {what}.</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
          >
            Tentar de novo
          </button>
        </>
      ) : (
        <p>Sem conexão. Não foi possível carregar {what}; tentaremos de novo quando a internet voltar.</p>
      )}
    </div>
  );
}
