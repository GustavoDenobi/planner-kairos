const MASTER_GAIN = 0.5;
const VOICE_PEAK_GAIN = 0.5;
/** Nível em que a nota segura fica soando, sem sumir, enquanto não for solta. */
const VOICE_SUSTAIN_GAIN = 0.22;
const ATTACK_SEC = 0.006;
const DECAY_TIME_CONSTANT_SEC = 0.45;
const RELEASE_TIME_CONSTANT_SEC = 0.07;
const RELEASE_TAIL_SEC = 0.6;
/** Força de cada harmônico, a partir do fundamental. */
const HARMONICS = [1, 0.55, 0.32, 0.2, 0.12, 0.08, 0.05, 0.03];

type Voice = { oscillator: OscillatorNode; release: GainNode };

/** Som do piano: cada nota soa até ser solta com `stop`. */
export class PianoEngine {
  private ctx: AudioContext | null = null;
  private master: AudioNode | null = null;
  private wave: PeriodicWave | null = null;
  private voices = new Map<number, Voice>();

  start(midi: number, frequency: number): void {
    this.stop(midi);
    const { ctx, master, wave } = this.ensureContext();
    // No iOS o áudio também fica "interrupted" depois de uma ligação.
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = frequency;

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(VOICE_PEAK_GAIN, now + ATTACK_SEC);
    envelope.gain.setTargetAtTime(
      VOICE_SUSTAIN_GAIN,
      now + ATTACK_SEC,
      DECAY_TIME_CONSTANT_SEC,
    );

    // Separado do envelope: soltar no meio do ataque não dá estalo.
    const release = ctx.createGain();
    oscillator.connect(envelope).connect(release).connect(master);
    oscillator.onended = () => release.disconnect();
    oscillator.start(now);
    this.voices.set(midi, { oscillator, release });
  }

  stop(midi: number): void {
    const voice = this.voices.get(midi);
    if (!voice || !this.ctx) {
      return;
    }
    this.voices.delete(midi);
    const now = this.ctx.currentTime;
    voice.release.gain.setValueAtTime(1, now);
    voice.release.gain.setTargetAtTime(0, now, RELEASE_TIME_CONSTANT_SEC);
    voice.oscillator.stop(now + RELEASE_TAIL_SEC);
  }

  dispose(): void {
    this.voices.clear();
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.wave = null;
  }

  private ensureContext() {
    if (this.ctx && this.master && this.wave) {
      return { ctx: this.ctx, master: this.master, wave: this.wave };
    }
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.gain.value = MASTER_GAIN;
    // Segura o volume quando muitas notas soam juntas.
    const compressor = ctx.createDynamicsCompressor();
    gain.connect(compressor).connect(ctx.destination);
    const wave = ctx.createPeriodicWave(
      new Float32Array(HARMONICS.length + 1),
      new Float32Array([0, ...HARMONICS]),
    );
    this.ctx = ctx;
    this.master = gain;
    this.wave = wave;
    return { ctx, master: gain, wave };
  }
}
