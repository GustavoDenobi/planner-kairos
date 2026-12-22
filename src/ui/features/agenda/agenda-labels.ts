import type { EventKind, ProgramItemStatus } from '@/domain/agenda';
import { formatAssignmentSummaryLabel } from '@/ui/features/ensemble/ensemble-labels';

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  rehearsal: 'Ensaio',
  service: 'Apresentação',
  class: 'Aula',
  special: 'Especial',
};

export const AGENDA_ERROR_MESSAGES: Record<string, string> = {
  invalid_type: 'Selecione um tipo de evento para continuar.',
  invalid_dates: 'A data de término deve ser posterior ao início. Revise as datas informadas.',
  invalid_name: 'Informe um nome válido antes de salvar.',
  invalid_kind: 'Selecione uma categoria do tipo de evento.',
  invalid_sort_order: 'Ordem inválida. Tente reordenar novamente.',
  duplicate_name: 'Já existe um tipo com esse nome. Escolha outro nome.',
  type_in_use: 'Este tipo está em uso por eventos. Remova-o dos eventos antes de excluir.',
  delete_failed: 'Não foi possível remover. Verifique sua conexão e tente novamente.',
  invalid_piece: 'Obra inválida na programação. Selecione outra obra do repertório.',
  distributed_single_unit: 'Selecione no máximo um trecho de partitura geral para esta obra.',
  distributed_general_score_only: 'Em obras por instrumento, o trecho da programação deve ser na partitura geral.',
  single_single_unit: 'Selecione no máximo um trecho de partitura para esta obra.',
  invalid_unit_file: 'Arquivo inválido na programação desta obra.',
  duplicate_unit_file: 'Não repita o mesmo arquivo na mesma linha da programação.',
  invalid_start_page: 'Página inicial inválida.',
  invalid_end_page: 'Página final inválida.',
  invalid_measures: 'Confira os compassos do trecho.',
  invalid_page_range: 'A página final deve ser maior ou igual à inicial.',
  piece_deleted: 'Esta obra foi removida do catálogo. Escolha outra obra na programação.',
  piece_not_found: 'Obra não encontrada. Ela pode ter sido removida — atualize a página.',
  not_found: 'Evento não encontrado. Ele pode ter sido removido — volte à agenda.',
  create_failed: 'Não foi possível criar o evento. Verifique os campos e tente novamente.',
  update_failed: 'Não foi possível atualizar o evento. Verifique os campos e tente novamente.',
  program_failed: 'Não foi possível salvar a programação. Tente novamente em instantes.',
  invalid_status: 'Status de execução inválido na programação.',
  cannot_create_event: 'Você não tem permissão para criar eventos.',
  audience_group_not_allowed: 'Você só pode associar grupos em que é professor ou regente.',
  audience_musician_not_allowed: 'Você só pode associar músicos dos grupos em que é professor ou regente.',
  not_allowed: 'Você não tem permissão para alterar este evento.',
  load_failed: 'Não foi possível carregar. Verifique a conexão e tente novamente.',
  not_a_member: 'Você não faz parte desta organização.',
  invalid_musician: 'Este músico não faz parte do evento.',
  absence_failed: 'Não foi possível registrar a ausência. Tente novamente.',
  end_date_required: 'Informe a data limite da recorrência.',
  end_date_beyond_limit: 'A data limite não pode ultrapassar 730 dias a partir da criação da série.',
  invalid_recurrence_interval: 'Intervalo de repetição inválido.',
  invalid_recurrence_weekday: 'Selecione ao menos um dia da semana.',
  invalid_recurrence_month_day: 'Dia do mês inválido.',
  invalid_recurrence_nth: 'Ocorrência mensal inválida.',
  recurrence_no_occurrences: 'A recorrência não gera nenhum evento no período informado.',
  recurrence_schedule_scope:
    'A data e o horário não podem ser aplicados a toda a série. Escolha só este evento ou este e os futuros.',
  recurrence_schedule_weekday:
    'A nova data não cai em um dos dias desta série. Ajuste o dia ou altere só este evento.',
  not_recurrence_event: 'Este evento não faz parte de uma série.',
  cancel_failed: 'Não foi possível cancelar o evento. Tente novamente.',
  restore_failed: 'Não foi possível restaurar o evento. Tente novamente.',
  already_cancelled: 'Este evento já está cancelado.',
  program_changed:
    'Outra pessoa mudou esta programação. Toque em “Mostrar” para ver a versão atual e refaça a alteração.',
  not_cancelled: 'Este evento não está cancelado.',
};


export const RECURRENCE_SCOPE_SAVE_LABELS: Record<
  'this' | 'following' | 'all_future',
  { title: string; description: string }
> = {
  this: {
    title: 'Só este evento',
    description: 'As demais ocorrências da série permanecem inalteradas.',
  },
  following: {
    title: 'Este e os futuros',
    description: 'Cria uma nova série a partir deste evento; o passado permanece como estava.',
  },
  all_future: {
    title: 'Toda a série (futuros)',
    description: 'Atualiza tipo, título, notas e público deste evento e dos futuros. As datas permanecem.',
  },
};

export const RECURRENCE_SCOPE_SAVE_SCHEDULE_LABELS: Record<
  'this' | 'following',
  { title: string; description: string }
> = {
  this: {
    title: 'Só este evento',
    description: 'Só esta aula muda de dia ou horário. As próximas continuam no calendário atual.',
  },
  following: {
    title: 'Este e os futuros',
    description:
      'As próximas passam a repetir no mesmo intervalo a partir deste horário. O que já passou permanece. Programa e faltas desta aula e das futuras são apagados, porque essas ocorrências são recriadas.',
  },
};

export const RECURRENCE_SCOPE_DELETE_LABELS: Record<
  'this' | 'following' | 'all_future',
  { title: string; description: string }
> = {
  this: {
    title: 'Só este evento',
    description: 'Remove apenas esta ocorrência.',
  },
  following: {
    title: 'Este e os futuros',
    description: 'Encerra a série a partir deste evento e remove as ocorrências futuras.',
  },
  all_future: {
    title: 'Toda a série (futuros)',
    description: 'Cancela a série e remove todos os eventos futuros.',
  },
};

export const RECURRENCE_SCOPE_CANCEL_LABELS: Record<
  'this' | 'following' | 'all_future',
  { title: string; description: string }
> = {
  this: {
    title: 'Só este evento',
    description: 'Marca apenas esta ocorrência como cancelada.',
  },
  following: {
    title: 'Este e os futuros',
    description: 'Marca este evento e todas as ocorrências futuras como cancelados.',
  },
  all_future: {
    title: 'Toda a série (futuros)',
    description: 'Marca este evento e todos os futuros da série como cancelados.',
  },
};

export const EVENT_CANCELLED_LABEL = 'Cancelado';

/** Badge na agenda quando todos os participantes (exceto o organizador) estão ausentes. */
export const EVENT_ALL_ABSENT_BADGE_LABEL = 'Ausente';

export function agendaErrorMessage(code: string): string {
  return AGENDA_ERROR_MESSAGES[code] ?? 'Algo deu errado. Verifique sua conexão e tente novamente.';
}

export function eventKindLabel(kind: EventKind): string {
  return EVENT_KIND_LABELS[kind];
}

export const PROGRAM_ITEM_STATUS_LABELS: Record<ProgramItemStatus, string> = {
  planned: 'Planejada',
  performed: 'Executada',
  skipped: 'Não executada',
};

export function programItemStatusLabel(status: ProgramItemStatus): string {
  return PROGRAM_ITEM_STATUS_LABELS[status];
}

export function birthdayCardTitle(fullName: string, ageTurning: number | null): string {
  if (ageTurning === null) {
    return fullName;
  }
  return `${fullName} – ${ageTurning} anos`;
}

export function formatBirthdayAssignmentLabel(
  assignment: Parameters<typeof formatAssignmentSummaryLabel>[0],
): string {
  return formatAssignmentSummaryLabel(assignment);
}

export function birthdayAgeLabel(ageTurning: number | null): string {
  if (ageTurning === null) {
    return 'Aniversário';
  }
  return `Completa ${ageTurning} anos`;
}
