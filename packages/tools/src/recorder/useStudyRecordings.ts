import { useCallback, useEffect, useState } from 'react';
import type { StudyRecordingRecord } from './recording-types';
import { useStudyRecordingSession, useStudyRecordingStore } from './recording-session-context';

type UseStudyRecordingsOptions = {
  organizationId: string | null;
  userId: string | null;
  /** Quando informado, lista só as gravações ligadas a esta obra. */
  pieceId?: string | null;
  /** Quando informado, lista só as gravações feitas neste arquivo. */
  pieceFileId?: string | null;
  /** Quando informado, lista só as gravações feitas nesta tarefa e ainda não enviadas. */
  practiceTaskId?: string | null;
};

/** Gravações locais do usuário, atualizadas quando a sessão salva ou recupera gravações. */
export function useStudyRecordings({
  organizationId,
  userId,
  pieceId = null,
  pieceFileId = null,
  practiceTaskId = null,
}: UseStudyRecordingsOptions) {
  const store = useStudyRecordingStore();
  const { recordingsVersion, notifyRecordingsChanged } = useStudyRecordingSession();
  const [recordings, setRecordings] = useState<StudyRecordingRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!organizationId || !userId) {
      setRecordings([]);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    void store.list(organizationId, userId)
      .then((rows) => {
        if (cancelled) {
          return;
        }
        setRecordings(
          rows.filter(
            (row) =>
              (!pieceId || row.pieceId === pieceId) &&
              (!pieceFileId || row.pieceFileId === pieceFileId) &&
              (!practiceTaskId ||
                (row.practiceTaskId === practiceTaskId && !row.practiceSubmissionId)),
          ),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setRecordings([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [organizationId, pieceFileId, pieceId, practiceTaskId, recordingsVersion, store, userId]);

  const removeRecording = useCallback(
    async (id: string) => {
      await store.remove(id);
      notifyRecordingsChanged();
    },
    [notifyRecordingsChanged, store],
  );

  const renameRecording = useCallback(
    async (id: string, title: string) => {
      const saved = await store.rename(id, title);
      if (saved !== null) {
        notifyRecordingsChanged();
      }
      return saved;
    },
    [notifyRecordingsChanged, store],
  );

  return { recordings, isLoading, removeRecording, renameRecording };
}
