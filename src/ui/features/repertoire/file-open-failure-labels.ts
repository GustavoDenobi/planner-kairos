import type { PieceFileOpenFailure, PieceFileOpenFailureReason } from '@/domain/repertoire';

export type PieceFileOpenFailureAction = 'retry' | 'sign_in' | null;

export type PieceFileOpenFailureCopy = {
  /** O que aconteceu, em uma linha. */
  title: string;
  /** Por que aconteceu. */
  cause: string;
  /** O que o músico pode fazer. */
  nextStep: string;
  /** Ação principal oferecida na tela, além de voltar. */
  action: PieceFileOpenFailureAction;
};

/** "Violino 1", "Violino 1 e Viola", "Violino 1, Violino 2 e Viola". */
export function formatPartNameList(names: string[] | undefined): string | null {
  const list = (names ?? []).filter((name) => name.trim().length > 0);
  if (list.length === 0) {
    return null;
  }
  if (list.length === 1) {
    return list[0] ?? null;
  }
  return `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
}

const ASK_ADMIN = 'Peça ao administrador da organização para';

export function describePieceFileOpenFailure(
  failure: PieceFileOpenFailure,
): PieceFileOpenFailureCopy {
  const fileParts = formatPartNameList(failure.filePartNames);
  const myParts = formatPartNameList(failure.myPartNames);

  const copy: Record<PieceFileOpenFailureReason, () => PieceFileOpenFailureCopy> = {
    file_not_found: () => ({
      title: 'Este arquivo não está mais na obra',
      cause: 'Ele foi removido ou substituído por uma versão nova.',
      nextStep: 'Volte à obra e abra a partitura pela lista de arquivos.',
      action: null,
    }),
    not_member: () => ({
      title: 'Você não faz parte desta organização',
      cause: 'A partitura pertence a uma organização da qual esta conta não é membro.',
      nextStep:
        'Se recebeu um convite, aceite-o com esta mesma conta. Se já aceitou, confira se entrou com o e-mail certo.',
      action: null,
    }),
    piece_deleted: () => ({
      title: 'Esta obra foi removida do repertório',
      cause: 'O administrador excluiu a obra, e as partituras dela não estão mais disponíveis.',
      nextStep: 'Se a obra ainda aparece num evento ou numa playlist, avise o administrador.',
      action: null,
    }),
    no_musician_profile: () => ({
      title: 'Sua conta não está ligada a um cadastro de músico',
      cause:
        'Você é membro da organização, mas sem o cadastro de músico o sistema não sabe seus grupos nem sua parte.',
      nextStep: `${ASK_ADMIN} vincular sua conta ao seu cadastro de músico.`,
      action: null,
    }),
    piece_without_audience: () => ({
      title: 'Esta obra ainda não foi compartilhada',
      cause: 'Nenhum grupo ou músico foi incluído no público da obra.',
      nextStep: `${ASK_ADMIN} compartilhar a obra com o seu grupo.`,
      action: null,
    }),
    not_in_audience: () => ({
      title: 'Esta obra não foi compartilhada com você',
      cause: 'Ela está disponível para outros grupos ou músicos, mas não para os seus grupos.',
      nextStep: `${ASK_ADMIN} incluir o seu grupo (ou você) no público da obra.`,
      action: null,
    }),
    piece_other_parts: () => ({
      title: 'Esta obra é só para outras partes',
      cause: [
        fileParts ? `A obra está restrita a ${fileParts}.` : 'A obra está restrita a outras partes.',
        myParts ? `Sua parte: ${myParts}.` : 'Você não tem parte definida.',
      ].join(' '),
      nextStep:
        'Se você deveria tocar esta obra, peça ao administrador da organização para ajustar a sua parte ou as partes da obra.',
      action: null,
    }),
    file_without_part: () => ({
      title: 'Este arquivo não está vinculado à sua parte',
      cause:
        'O arquivo não tem nenhuma parte definida, e nesta obra cada músico só abre os arquivos da própria parte.',
      nextStep: `${ASK_ADMIN} vincular o arquivo à sua parte ou liberar todos os arquivos da obra.`,
      action: null,
    }),
    no_part_assigned: () => ({
      title: 'Você ainda não tem uma parte definida',
      cause: fileParts
        ? `Este arquivo é para ${fileParts}, e cada músico só abre os arquivos da própria parte.`
        : 'Cada músico só abre os arquivos da própria parte.',
      nextStep: `${ASK_ADMIN} definir a sua parte no grupo.`,
      action: null,
    }),
    file_other_parts: () => ({
      title: 'Este arquivo é de outra parte',
      cause: [
        fileParts ? `Este arquivo é para ${fileParts}.` : 'Este arquivo é de outra parte.',
        myParts ? `Sua parte: ${myParts}.` : null,
      ]
        .filter(Boolean)
        .join(' '),
      nextStep:
        'Volte à obra e abra a partitura da sua parte. Se a sua parte estiver errada, avise o administrador.',
      action: null,
    }),
    lesson_locked: () => ({
      title: 'Esta lição ainda não foi liberada',
      cause: 'O professor libera as lições desta obra aos poucos, e esta ainda não foi liberada para você.',
      nextStep: 'Quando o professor liberar a lição, ela abre normalmente.',
      action: null,
    }),
    offline_not_cached: () => ({
      title: 'Sem internet, e a partitura não está salva no aparelho',
      cause: 'Para abrir sem conexão, a partitura precisa ter sido salva antes neste aparelho.',
      nextStep:
        'Conecte-se e tente de novo. Para usar sem internet depois, toque em "Manter no dispositivo" enquanto estiver conectado.',
      action: 'retry',
    }),
    offline_copy_damaged: () => ({
      title: 'A cópia salva neste aparelho estava danificada',
      cause: 'O arquivo guardado no aparelho não abria, por isso foi apagado.',
      nextStep: 'Conecte-se à internet e tente de novo para baixar a partitura outra vez.',
      action: 'retry',
    }),
    session_expired: () => ({
      title: 'Sua sessão expirou',
      cause: 'Por segurança, o acesso precisa ser renovado de tempos em tempos.',
      nextStep: 'Entre de novo e abra a partitura outra vez.',
      action: 'sign_in',
    }),
    network: () => ({
      title: 'Não foi possível falar com o servidor',
      cause: 'A conexão caiu ou está instável.',
      nextStep: 'Verifique a internet e tente de novo.',
      action: 'retry',
    }),
    storage_missing: () => ({
      title: 'O PDF desta partitura não está no servidor',
      cause: 'O arquivo aparece na obra, mas o PDF não foi encontrado no armazenamento.',
      nextStep: 'Avise o administrador para enviar o arquivo de novo.',
      action: null,
    }),
    pdf_invalid: () => ({
      title: 'O PDF desta partitura está danificado',
      cause: 'O arquivo enviado não é um PDF válido e não abre em nenhum aparelho.',
      nextStep: 'Avise o administrador para enviar o arquivo de novo.',
      action: null,
    }),
    pdf_password: () => ({
      title: 'O PDF está protegido por senha',
      cause: 'O arquivo foi enviado com senha, e o leitor não consegue abri-lo.',
      nextStep: 'Avise o administrador para enviar uma versão sem senha.',
      action: null,
    }),
    browser_unsupported: () => ({
      title: 'Este navegador não consegue abrir partituras',
      cause: 'O leitor precisa de uma versão mais recente do navegador.',
      nextStep:
        'Atualize o sistema do aparelho e o navegador (ou o app) e tente de novo. Outra opção é abrir em outro aparelho.',
      action: null,
    }),
    not_a_score: () => ({
      title: 'Este arquivo não é uma partitura',
      cause: 'O link aponta para um áudio ou outro tipo de arquivo.',
      nextStep: 'Volte à obra e escolha uma partitura.',
      action: null,
    }),
    unknown: () => ({
      title: 'Não foi possível abrir a partitura',
      cause: 'Aconteceu um erro inesperado.',
      nextStep: 'Tente de novo. Se continuar, avise o administrador informando a obra e o arquivo.',
      action: 'retry',
    }),
  };

  return copy[failure.reason]();
}
