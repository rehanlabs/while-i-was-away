import type { TimeMood } from '../scene/plazaConfig';

export type TradeFxKind = 'gold' | 'trust' | 'warn';

const DRONE_TUNING: Record<TimeMood, { freq: number; cutoff: number; gain: number }> = {
  twilight: { freq: 110, cutoff: 340, gain: 0.055 },
  midnight: { freq: 92.5, cutoff: 480, gain: 0.068 },
  dawn: { freq: 130.8, cutoff: 420, gain: 0.048 },
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.8;
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.unlocked = true;
    this.startAmbience(ctx, master);
    if (ctx.state === 'suspended') void ctx.resume();
  }

  private startAmbience(ctx: AudioContext, dest: AudioNode): void {
    // 1. Floor Gate harmonic drone
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = DRONE_TUNING.twilight.cutoff;
    filter.Q.value = 1.6;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.001;
    droneGain.gain.linearRampToValueAtTime(DRONE_TUNING.twilight.gain, ctx.currentTime + 1.4);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = DRONE_TUNING.twilight.freq;
    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = DRONE_TUNING.twilight.freq * 1.5;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 70;
    lfo.connect(lfoGain).connect(filter.frequency);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(droneGain).connect(dest);
    oscA.start();
    oscB.start();
    lfo.start();

    this.droneOscA = oscA;
    this.droneOscB = oscB;
    this.droneFilter = filter;
    this.droneGain = droneGain;

    // 2. Soft filtered plaza air noise loop
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 520;
    airFilter.Q.value = 0.7;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.018;
    noise.connect(airFilter).connect(airGain).connect(dest);
    noise.start();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.8, now, 0.06);
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMood(mood: TimeMood): void {
    if (!this.ctx || !this.droneOscA || !this.droneOscB || !this.droneFilter || !this.droneGain) return;
    const t = DRONE_TUNING[mood];
    const now = this.ctx.currentTime;
    this.droneOscA.frequency.setTargetAtTime(t.freq, now, 0.45);
    this.droneOscB.frequency.setTargetAtTime(t.freq * 1.5, now, 0.45);
    this.droneFilter.frequency.setTargetAtTime(t.cutoff, now, 0.5);
    this.droneGain.gain.setTargetAtTime(t.gain, now, 0.5);
    this.playMoodSweep(mood);
  }

  playUiClick(): void {
    this.tone(620, 420, 0.06, 'triangle', 0.08);
  }

  playFootstep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const pitch = 135 + Math.random() * 45;
    this.tone(pitch, pitch * 0.48, 0.055, 'sine', 0.065);
  }

  playVisitorGreet(): void {
    this.tone(523.25, 523.25, 0.22, 'sine', 0.075, 0);
    this.tone(659.25, 659.25, 0.3, 'triangle', 0.065, 0.085);
  }

  playTradeFx(kind: TradeFxKind): void {
    if (kind === 'gold') {
      this.tone(987.77, 1046.5, 0.14, 'triangle', 0.11, 0);
      this.tone(1318.5, 1396.9, 0.18, 'sine', 0.09, 0.06);
      this.tone(1567.98, 1567.98, 0.28, 'sine', 0.075, 0.12);
    } else if (kind === 'trust') {
      this.tone(440, 440, 0.32, 'sine', 0.09, 0);
      this.tone(554.37, 554.37, 0.34, 'sine', 0.075, 0.05);
      this.tone(659.25, 659.25, 0.4, 'triangle', 0.065, 0.1);
    } else {
      this.tone(190, 95, 0.22, 'sawtooth', 0.075, 0);
      this.tone(145, 78, 0.25, 'triangle', 0.085, 0.05);
    }
  }

  private playMoodSweep(mood: TimeMood): void {
    if (mood === 'midnight') {
      this.tone(540, 185, 0.55, 'sine', 0.09, 0);
      this.tone(360, 138, 0.65, 'triangle', 0.06, 0.06);
    } else if (mood === 'dawn') {
      this.tone(261.6, 523.25, 0.5, 'sine', 0.08, 0);
      this.tone(392.0, 659.25, 0.55, 'triangle', 0.055, 0.08);
    } else {
      this.tone(330, 440, 0.35, 'sine', 0.065, 0);
    }
  }

  private tone(
    startFreq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
