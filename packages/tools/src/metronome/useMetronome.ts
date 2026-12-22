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
  normalizeBeatsPerMeasure,
  type MetronomeBeatsPerMeasure,
} from './metronome-engine';
import { registerTapTempo } from './tap-tempo';

type UseMetronomeOptions = {
  userId: string | null;
};

/** Tempos e andamento pedidos pela partitura; ausente: fica como está. */
export type MetronomePlaybackTempo = { bpm?: number; beatsPerMeasure?: number };

type PlaybackTempo = { bpm?: number; beatsPerMeasure?: MetronomeBeatsPerMeasure };

const NO_PLAYBACK_TEMPO: PlaybackTempo = {};

function mergePlaybackTempo(current: PlaybackTempo, tempo: MetronomePlaybackTempo): PlaybackTempo {
  const bpm = tempo.bpm === undefined ? current.bpm : clampMetronomeBpm(tempo.bpm);
  const beatsPerMeasure =
    tempo.beatsPerMeasure === undefined
      ? current.beatsPerMeasure
      : normalizeBeatsPerMeasure(tempo.beatsPerMeasure);
  return bpm === current.bpm && beatsPerMeasure === current.beatsPerMeasure
    ? current
    : { bpm, beatsPerMeasure };
}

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
  const [chosenBpm, setBpmState] = useState(DEFAULT_METRONOME_BPM);
  const [chosenBeats, setBeatsPerMeasureState] = useState<MetronomeBeatsPerMeasure>(
    DEFAULT_METRONOME_BEATS,
  );
  // O que a partitura pede vale só enquanto toca: ao parar, volta a escolha do usuário.
  const [playbackTempo, setPlaybackTempoState] = useState<PlaybackTempo>(NO_PLAYBACK_TEMPO);
  const bpm = playbackTempo.bpm ?? chosenBpm;
  const beatsPerMeasure = playbackTempo.beatsPerMeasure ?? chosenBeats;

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

  const ensureEngine = useCallback((tempo: PlaybackTempo) => {
    const startBpm = tempo.bpm ?? bpm;
    const startBeats = tempo.beatsPerMeasure ?? beatsPerMeasure;
    if (!engineRef.current) {
      engineRef.current = new MetronomeEngine({
        bpm: startBpm,
        beatsPerMeasure: startBeats,
        volume: METRONOME_VOLUME,
      });
    } else {
      engineRef.current.setBpm(startBpm);
      engineRef.current.setBeatsPerMeasure(startBeats);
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
    setPlaybackTempoState(NO_PLAYBACK_TEMPO);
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

  /** Começa ou para. Ao começar, `tempo` vale desde o primeiro tempo, só nesta vez. */
  const togglePlay = useCallback(async (tempo?: MetronomePlaybackTempo) => {
    if (isPlaying) {
      stop();
      return;
    }

    const startTempo = mergePlaybackTempo(NO_PLAYBACK_TEMPO, tempo ?? {});
    setPlaybackTempoState(startTempo);
    const engine = ensureEngine(startTempo);
    await engine.start();
    setIsPlaying(true);
  }, [ensureEngine, isPlaying, stop]);

  const setBpm = useCallback(
    (nextBpm: number) => {
      const clamped = clampMetronomeBpm(nextBpm);
      setBpmState(clamped);
      setPlaybackTempoState((current) => ({ ...current, bpm: undefined }));
      persistPreferences({ metronomeBpm: clamped });
    },
    [persistPreferences],
  );

  const setBeatsPerMeasure = useCallback(
    (nextBeats: MetronomeBeatsPerMeasure) => {
      setBeatsPerMeasureState(nextBeats);
      setPlaybackTempoState((current) => ({ ...current, beatsPerMeasure: undefined }));
      persistPreferences({ metronomeBeatsPerMeasure: nextBeats });
    },
    [persistPreferences],
  );

  /** Muda tempos e andamento até parar, sem gravar como preferência. */
  const setPlaybackTempo = useCallback((tempo: MetronomePlaybackTempo) => {
    setPlaybackTempoState((current) => mergePlaybackTempo(current, tempo));
  }, []);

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
    setPlaybackTempo,
    registerTap,
    subscribeBeat,
  };
}

/** Recebe o índice do tempo dentro do compasso (0 = tempo forte). */
export type MetronomeBeatListener = (beatIndex: number) => void;

export type MetronomeController = ReturnType<typeof useMetronome>;
