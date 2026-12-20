export type StudyRecordingRecord = {
  id: string;
  /** Acervo a que a gravação pertence (organização, no Planner). */
  organizationId: string;
  userId: string;
  title: string;
  createdAt: string;
  durationMs: number;
  mimeType: string;
  byteSize: number;
  /** Áudio. Ausente nas listas dos armazenamentos que só o leem quando pedido (`readAudio`). */
  blob?: Blob;
  /** Obra em que a gravação começou (gravações do leitor de partituras). */
  pieceId?: string | null;
  /** Arquivo em que a gravação começou. */
  pieceFileId?: string | null;
  /** Página em que a gravação começou. */
  startPage?: number | null;
  /** Páginas exibidas durante a gravação, com o instante (em segundos de áudio). */
  pageMarks?: StudyRecordingPageMark[];
  /** Recuperada de uma sessão interrompida (aba fechada, travamento). */
  recovered?: boolean;
  /** Tarefa em que a gravação foi feita: só essas podem ser enviadas a ela. */
  practiceTaskId?: string | null;
  /** Título da tarefa no momento da gravação (exibido em Ferramentas). */
  practiceTaskTitle?: string | null;
  /** Envio criado com esta gravação (some da lista de "para enviar"). */
  practiceSubmissionId?: string | null;
};

export type StudyRecordingPageMark = {
  atSec: number;
  pieceFileId: string;
  page: number;
};

/** Sessão de gravação em andamento, persistida para recuperação após interrupção. */
export type StudyRecordingDraftRecord = {
  id: string;
  organizationId: string;
  userId: string;
  title: string;
  mimeType: string;
  startedAt: string;
  updatedAt: string;
  durationMs: number;
  pieceId: string | null;
  pieceFileId: string | null;
  startPage: number | null;
  pageMarks: StudyRecordingPageMark[];
  /** Tarefa em que a gravação foi feita: só essas podem ser enviadas a ela. */
  practiceTaskId?: string | null;
  /** Título da tarefa no momento da gravação (exibido em Ferramentas). */
  practiceTaskTitle?: string | null;
};

export type StudyRecordingDraftChunkRecord = {
  draftId: string;
  seq: number;
  blob: Blob;
};

export type StudyRecordingInput = {
  organizationId: string;
  userId: string;
  title: string;
  durationMs: number;
  mimeType: string;
  blob: Blob;
  pieceId?: string | null;
  pieceFileId?: string | null;
  startPage?: number | null;
  pageMarks?: StudyRecordingPageMark[];
  recovered?: boolean;
  createdAt?: string;
  practiceTaskId?: string | null;
  practiceTaskTitle?: string | null;
};

export const STUDY_RECORDING_TITLE_MAX_LENGTH = 120;

/** Armazenamento local das gravações, fornecido por cada app. Deve ser uma referência estável. */
export type StudyRecordingStore = {
  list: (organizationId: string, userId: string) => Promise<StudyRecordingRecord[]>;
  /** Lê o áudio de uma gravação listada sem ele. Rejeita se o arquivo se perdeu. */
  readAudio?: (id: string) => Promise<Blob>;
  add: (input: StudyRecordingInput) => Promise<StudyRecordingRecord>;
  /** Retorna o título salvo (aparado), ou null se vazio. */
  rename: (id: string, title: string) => Promise<string | null>;
  remove: (id: string) => Promise<void>;
  createDraft: (draft: StudyRecordingDraftRecord) => Promise<void>;
  /** Acrescenta um trecho de áudio ao rascunho e atualiza duração e marcas de página. */
  appendDraftChunk: (input: {
    draftId: string;
    seq: number;
    blob: Blob;
    durationMs: number;
    pageMarks: StudyRecordingPageMark[];
  }) => Promise<void>;
  removeDraft: (draftId: string) => Promise<void>;
  /** Converte em gravações os rascunhos de sessões interrompidas. */
  recoverStaleDrafts: (userId: string) => Promise<StudyRecordingRecord[]>;
  /** Pede ao sistema que não apague o armazenamento local. */
  requestPersistence: () => Promise<boolean>;
};
