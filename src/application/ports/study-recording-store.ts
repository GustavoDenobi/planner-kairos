import type { StudyRecordingStore } from '@kairos/tools/recording-types';

/** Gravações locais do Planner: as do pacote de ferramentas mais o envio a tarefas. */
export type PlannerStudyRecordingStore = StudyRecordingStore & {
  /** Marca a gravação como enviada à tarefa (deixa de aparecer como pendente de envio). */
  markSubmitted: (id: string, submissionId: string) => Promise<void>;
};
