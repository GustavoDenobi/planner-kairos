import { IconMetronome } from '@kairos/ui/icons';
import { MetronomePlayButton, MetronomePulse } from './MetronomeBar';
import { MetronomeSettings } from './MetronomeSettings';
import { useMetronome } from './useMetronome';

type StudyMetronomeCardProps = {
  userId: string | null;
};

export function StudyMetronomeCard({ userId }: StudyMetronomeCardProps) {
  const metronome = useMetronome({ userId });
  return (
    <section
      aria-labelledby="study-metronome-heading"
      className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <h2
        id="study-metronome-heading"
        className="flex shrink-0 items-center gap-2 text-base font-semibold text-text"
      >
        <IconMetronome className="h-5 w-5 shrink-0" aria-hidden />
        Metrônomo
      </h2>
      <div className="mt-4 flex min-h-0 flex-1 flex-col justify-center gap-5">
        <div className="flex items-center justify-center gap-4">
          <MetronomePlayButton metronome={metronome} className="h-12 w-12" iconClassName="h-6 w-6" />
          <span className="text-2xl text-text">
            <MetronomePulse metronome={metronome}>
              <span className="font-semibold tabular-nums">{metronome.bpm}</span> BPM
            </MetronomePulse>
          </span>
        </div>
        <MetronomeSettings metronome={metronome} />
      </div>
    </section>
  );
}
