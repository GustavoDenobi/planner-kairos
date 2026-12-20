const ERROR_MESSAGES: Record<string, string> = {
  invalid_name: 'Informe um nome para o setlist antes de salvar.',
  empty_playlist: 'Adicione pelo menos uma partitura PDF ao setlist.',
  invalid_file: 'Arquivo inválido. Selecione outra partitura do repertório.',
  invalid_file_kind: 'Apenas partituras PDF podem entrar no setlist.',
  not_found: 'Setlist não encontrado. Ele pode ter sido removido — volte à lista.',
  load_failed: 'Não foi possível abrir o setlist. Verifique sua conexão e tente novamente.',
  save_failed: 'Não foi possível salvar o setlist. Verifique sua conexão e tente novamente.',
  source_event_audience_required:
    'Não foi possível gravar os participantes da aula neste setlist. Abra o evento e tente de novo.',
  create_failed: 'Não foi possível criar o setlist. Verifique o nome e tente novamente.',
  delete_failed: 'Não foi possível excluir o setlist. Verifique sua conexão e tente novamente.',
};

export function readingPlaylistErrorMessage(code: string): string {
  return ERROR_MESSAGES[code] ?? 'Algo deu errado. Verifique sua conexão e tente novamente.';
}
