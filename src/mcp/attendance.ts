/**
 * Frequência por período: quem foi convocado (formações do evento + músicos convidados)
 * e quem foi marcado ausente. Quem não foi marcado conta como presente.
 * Usa as atribuições ATUAIS das formações: quem saiu antes do fim do período não aparece,
 * e quem entrou depois conta como convocado também nos eventos anteriores.
 */

export type AttendanceEvent = {
  id: string;
  groupIds: string[];
  /** Convidados avulsos (event_musicians). */
  musicianIds: string[];
  absentMusicianIds: Set<string>;
};

export type AttendanceMember = {
  musicianId: string;
  musicianName: string;
  groupId: string;
  groupName: string;
  sectionName: string | null;
};

export type AttendanceMusicianRow = {
  musico: string;
  convocacoes: number;
  ausencias: number;
  presencaPercentual: number | null;
};

export type AttendanceSectionRow = {
  formacao: string;
  naipe: string;
  convocacoes: number;
  ausencias: number;
  presencaPercentual: number | null;
};

export type AttendanceSummary = {
  eventosConsiderados: number;
  musicos: AttendanceMusicianRow[];
  naipes: AttendanceSectionRow[];
};

function percent(present: number, total: number): number | null {
  if (total === 0) {
    return null;
  }
  return Math.round((present / total) * 1000) / 10;
}

export function summarizeAttendance(input: {
  events: AttendanceEvent[];
  members: AttendanceMember[];
  /** Nomes de quem só aparece como convidado avulso. */
  musicianNames: Map<string, string>;
}): AttendanceSummary {
  const membersByGroup = new Map<string, AttendanceMember[]>();
  for (const member of input.members) {
    const list = membersByGroup.get(member.groupId) ?? [];
    list.push(member);
    membersByGroup.set(member.groupId, list);
  }

  const musicianStats = new Map<string, { name: string; invited: number; absent: number }>();
  const sectionStats = new Map<string, { group: string; section: string; invited: number; absent: number }>();

  for (const event of input.events) {
    const invited = new Map<string, string>();
    for (const groupId of event.groupIds) {
      for (const member of membersByGroup.get(groupId) ?? []) {
        invited.set(member.musicianId, member.musicianName);

        const sectionKey = `${member.groupId}::${member.sectionName ?? ''}`;
        const section = sectionStats.get(sectionKey) ?? {
          group: member.groupName,
          section: member.sectionName ?? 'Sem naipe',
          invited: 0,
          absent: 0,
        };
        section.invited += 1;
        if (event.absentMusicianIds.has(member.musicianId)) {
          section.absent += 1;
        }
        sectionStats.set(sectionKey, section);
      }
    }
    for (const musicianId of event.musicianIds) {
      if (!invited.has(musicianId)) {
        invited.set(musicianId, input.musicianNames.get(musicianId) ?? 'Músico');
      }
    }

    for (const [musicianId, name] of invited) {
      const stats = musicianStats.get(musicianId) ?? { name, invited: 0, absent: 0 };
      stats.invited += 1;
      if (event.absentMusicianIds.has(musicianId)) {
        stats.absent += 1;
      }
      musicianStats.set(musicianId, stats);
    }
  }

  const musicos = [...musicianStats.values()]
    .map((stats) => ({
      musico: stats.name,
      convocacoes: stats.invited,
      ausencias: stats.absent,
      presencaPercentual: percent(stats.invited - stats.absent, stats.invited),
    }))
    .sort((a, b) => b.ausencias - a.ausencias || a.musico.localeCompare(b.musico, 'pt-BR'));

  const naipes = [...sectionStats.values()]
    .map((stats) => ({
      formacao: stats.group,
      naipe: stats.section,
      convocacoes: stats.invited,
      ausencias: stats.absent,
      presencaPercentual: percent(stats.invited - stats.absent, stats.invited),
    }))
    .sort((a, b) => a.formacao.localeCompare(b.formacao, 'pt-BR') || a.naipe.localeCompare(b.naipe, 'pt-BR'));

  return { eventosConsiderados: input.events.length, musicos, naipes };
}
