export function OfflineUnavailableMessage() {
  return (
    <div className="rounded-xl border border-border bg-surface p-6 text-center">
      <h2 className="text-lg font-semibold text-text">Indisponível offline</h2>
      <p className="mt-2 text-sm text-muted">
        Esta página precisa de internet. Sem conexão, Início, Agenda, Setlist, Tarefas e Avisos
        mostram o que está salvo neste aparelho.
      </p>
    </div>
  );
}
