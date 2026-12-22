import { useCallback, useEffect, useRef, useState } from 'react';
import { useScreenWakeLock } from '@kairos/ui/useScreenWakeLock';
import { useToolPreferences } from '../preferences';
import {
  clampMetronomeBpm,
  DEFAULT_METRONOME_BEATS,
  DEFAULT_METRONOME_BPM,
  MetronomeEngine,
  METRONOME_MAX_BPM,
  METRONOME_MIN_BPM,
  METRONOME_VOLUME,
  type MetronomeBeatsPerMeasure,
} from './metronome-engine';
import { registerTapTempo } from './tap-tempo';

type UseMetronomeOptions = {
  userId: string | null;
};

export function useMetronome({ userId }: UseMetronomeOptions) {
  const toolPreferences = useToolPreferences();
  const engineRef = useRef<MetronomeEngine | null>(null);
  const persistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimestampsRef = useRef<number[]>([]);

  const [isPlaying, setIsPlaying] = useState(false);
  useScreenWakeLock(isPlaying);
  const [beatPulse, setBeatPulse] = useState(0);
  const [downbeatPulse, setDownbeatPulse] = useState(false);
  const beatPulseTimeoutsRef = useRef<number[]>([]);
  const beatListenersRef = useRef(new Set<MetronomeBeatListener>());
  const [bpm, setBpmState] = useState(DEFAULT_METRONOME_BPM);
  const [beatsPerMeasure, setBeatsPerMeasureState] = useState<MetronomeBeatsPerMeasure>(
    DEFAULT_METRONOME_BEATS,
  );

  const persistPreferences = useCallback(
    (
      patch: Partial<{
        metronomeBpm: number;
        metronomeBeatsPerMeasure: number;
      }>,
    ) => {
      if (!userId) {
        return;
      }

      if (persistTimeoutRef.current) {
        clearTimeout(persistTimeoutRef.current);
      }

      persistTimeoutRef.current = setTimeout(() => {
        toolPreferences.saveMetronome(userId, patch);
      }, 300);
    },
    [toolPreferences, userId],
  );

  useEffect(() => {
    if (!userId) {
      setBpmState(DEFAULT_METRONOME_BPM);
      setBeatsPerMeasureState(DEFAULT_METRONOME_BEATS);
      return;
    }

    const preferences = toolPreferences.loadMetronome(userId);
    setBpmState(preferences.metronomeBpm ?? DEFAULT_METRONOME_BPM);
    setBeatsPerMeasureState(
      (preferences.metronomeBeatsPerMeasure ?? DEFAULT_METRONOME_BEATS) as MetronomeBeatsPerMeasure,
    );
  }, [toolPreferences, userId]);

  const clearBeatPulseTimeouts = useCallback(() => {
    for (const timeoutId of beatPulseTimeoutsRef.current) {
      window.clearTimeout(timeoutId);
    }
    beatPulseTimeoutsRef.current = [];
  }, []);

  const scheduleBeatPulse = useCallback((beatIndex: number, delaySec: number) => {
    const timeoutId = window.setTimeout(() => {
      beatPulseTimeoutsRef.current = beatPulseTimeoutsRef.current.filter((id) => id !== timeoutId);
      setDownbeatPulse(beatIndex === 0);
      setBeatPulse((value) => value + 1);
      for (const listener of beatListenersRef.current) {
        listener(beatIndex);
      }
    }, Math.max(0, delaySec) * 1000);
    beatPulseTimeoutsRef.current.push(timeoutId);
  }, []);

  const ensureEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new MetronomeEngine({
        bpm,
        beatsPerMeasure,
        volume: METRONOME_VOLUME,
      });
    } else {
      engineRef.current.setBpm(bpm);
      engineRef.current.setBeatsPerMeasure(beatsPerMeasure);
      engineRef.current.setVolume(METRONOME_VOLUME);
    }

    engineRef.current.setOnBeat((beatIndex, delaySec) => {
      scheduleBeatPulse(beatIndex, delaySec);
    });

    return engineRef.current;
  }, [bpm, beatsPerMeasure, scheduleBeatPulse]);

  useEffect(() => {
    if (!engineRef.current || !isPlaying) {
      return;
    }

    engineRef.current.setBpm(bpm);
    engineRef.current.setBeatsPerMeasure(beatsPerMeasure);
    engineRef.current.setVolume(METRONOME_VOLUME);
  }, [bpm, beatsPerMeasure, isPlaying]);

  const stop = useCallback(() => {
    engineRef.current?.stop();
    engineRef.current = null;
    clearBeatPulseTimeouts();
    setBeatPulse(0);
    setDownbeatPulse(false);
    setIsPlaying(false);
  }, [clearBeatPulseTimeouts]);

  useEffect(() => {
    return () => {
      if (persistTimeoutRef.current) {
        clearTimeout(persistTimeoutRef.current);
      }
      engineRef.current?.stop();
      engineRef.current = null;
      for (const timeoutId of beatPulseTimeoutsRef.current) {
        window.clearTimeout(timeoutId);
      }
      beatPulseTimeoutsRef.current = [];
    };
  }, []);

  const togglePlay = useCallback(async () => {
    if (isPlaying) {
      stop();
      return;
    }

    const engine = ensureEngine();
    await engine.start();
    setIsPlaying(true);
  }, [ensureEngine, isPlaying, stop]);

  const setBpm = useCallback(
    (nextBpm: number) => {
      const clamped = clampMetronomeBpm(nextBpm);
      setBpmState(clamped);
      persistPreferences({ metronomeBpm: clamped });
    },
    [persistPreferences],
  );

  const setBeatsPerMeasure = useCallback(
    (nextBeats: MetronomeBeatsPerMeasure) => {
      setBeatsPerMeasureState(nextBeats);
      persistPreferences({ metronomeBeatsPerMeasure: nextBeats });
    },
    [persistPreferences],
  );

  /** Avisa cada tempo na hora em que soa; devolve como cancelar. */
  const subscribeBeat = useCallback((listener: MetronomeBeatListener) => {
    beatListenersRef.current.add(listener);
    return () => {
      beatListenersRef.current.delete(listener);
    };
  }, []);

  const registerTap = useCallback(() => {
    const result = registerTapTempo(tapTimestampsRef.current, Date.now());
    tapTimestampsRef.current = result.taps;

    if (result.bpm !== null) {
      setBpm(result.bpm);
    }
  }, [setBpm]);

  return {
    isPlaying,
    beatPulse,
    downbeatPulse,
    bpm,
    beatsPerMeasure,
    minBpm: METRONOME_MIN_BPM,
    maxBpm: METRONOME_MAX_BPM,
    togglePlay,
    stop,
    setBpm,
    setBeatsPerMeasure,
    registerTap,
    subscribeBeat,
  };
}

/** Recebe o índice do tempo dentro do compasso (0 = tempo forte). */
export type MetronomeBeatListener = (beatIndex: number) => void;

export type MetronomeController = ReturnType<typeof useMetronome>;
