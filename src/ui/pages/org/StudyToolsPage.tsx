import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { useEnsemble } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { StudyMetronomeCard } from '@kairos/tools/StudyMetronomeCard';
import { useStudyRecordingSession } from '@kairos/tools/recording-session-context';
import { StudyPianoCard } from '@kairos/tools/StudyPianoCard';
import { StudyRecorderCard } from '@kairos/tools/StudyRecorderCard';
import { StudyTimerCard } from '@kairos/tools/StudyTimerCard';
import { StudyTunerCard } from '@kairos/tools/StudyTunerCard';
import { mapTransposePartOptions } from '@/ui/features/repertoire/transpose-part-options';
import { pageContentClass } from '@kairos/ui/ListPageLayout';

export function StudyToolsPage() {
  const { orgSlug } = useParams();
  const ensemble = useEnsemble();
  const { userId } = useAuth();
  const { resolveOrgBySlug } = useOrg();
  const org = orgSlug ? resolveOrgBySlug(orgSlug) : null;

  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const { isMicrophoneClaimed } = useStudyRecordingSession();

  useEffect(() => {
    if (!org) {
      setParts([]);
      return;
    }

    let cancelled = false;

    void ensemble.listParts(org.id).then((result) => {
      if (cancelled) {
        return;
      }
      setParts(result.ok ? result.value : []);
    });

    return () => {
      cancelled = true;
    };
  }, [ensemble, org]);

  const partOptions = useMemo(() => mapTransposePartOptions(parts), [parts]);

  return (
    <div className={`${pageContentClass} space-y-6`}>
      <header>
        <h1 className="text-2xl font-semibold text-text">Ferramentas</h1>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch">
        <StudyTunerCard
          userId={userId}
          partOptions={partOptions}
          microphoneBlocked={isMicrophoneClaimed}
        />
        <StudyMetronomeCard userId={userId} />
        <div className="min-w-0 lg:col-span-2">
          <StudyPianoCard userId={userId} />
        </div>
        <div className="lg:col-span-2">
          <StudyTimerCard />
        </div>
        <div className="lg:col-span-2">
          <StudyRecorderCard organizationId={org?.id ?? null} userId={userId} />
        </div>
      </div>
    </div>
  );
}
