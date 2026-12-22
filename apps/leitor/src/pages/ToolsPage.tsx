import type { TransposePartOption } from '@kairos/tools/TunerSettings';
import { useStudyRecordingSession } from '@kairos/tools/recording-session-context';
import { StudyMetronomeCard } from '@kairos/tools/StudyMetronomeCard';
import { StudyPianoCard } from '@kairos/tools/StudyPianoCard';
import { StudyRecorderCard } from '@kairos/tools/StudyRecorderCard';
import { StudyTimerCard } from '@kairos/tools/StudyTimerCard';
import { StudyTunerCard } from '@kairos/tools/StudyTunerCard';
import { pageContentClass } from '@kairos/ui/ListPageLayout';
import { useOpenRecordingScore } from '../app/useOpenRecordingScore';
import { LOCAL_LIBRARY_ID, LOCAL_USER_ID } from '../data/recordings';
import { AboutCard } from './AboutCard';
import { BackupCard } from './BackupCard';

/** Sem cadastro de instrumentos: a transposição é escolhida só pelo tom. */
const NO_PARTS: TransposePartOption[] = [];

export function ToolsPage() {
  const { isMicrophoneClaimed } = useStudyRecordingSession();
  const openScore = useOpenRecordingScore();

  return (
    <div className={`${pageContentClass} space-y-6`}>
      <h1 className="text-2xl font-semibold text-text">Ferramentas</h1>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch">
        <StudyTunerCard
          userId={LOCAL_USER_ID}
          partOptions={NO_PARTS}
          microphoneBlocked={isMicrophoneClaimed}
        />
        <StudyMetronomeCard userId={LOCAL_USER_ID} />
        <div className="min-w-0 lg:col-span-2">
          <StudyPianoCard userId={LOCAL_USER_ID} />
        </div>
        <div className="lg:col-span-2">
          <StudyTimerCard />
        </div>
        <div className="lg:col-span-2">
          <StudyRecorderCard
            organizationId={LOCAL_LIBRARY_ID}
            userId={LOCAL_USER_ID}
            onOpenScore={openScore}
          />
        </div>
        <div className="lg:col-span-2">
          <BackupCard />
        </div>
        <div className="lg:col-span-2">
          <AboutCard />
        </div>
      </div>
    </div>
  );
}
