export type TimeMood = 'twilight' | 'midnight' | 'dawn';
export type TradeFxKind = 'gold' | 'trust' | 'warn';

const MUSIC_VOL = 0.28;
const SFX_VOL = 0.88;
const MIDI_HZ = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private musicStarted = false;
  private readonly onVis = () => { if (this.ctx) void (document.hidden ? this.ctx.suspend() : this.ctx.resume()); };
  private readonly onHide = () => { if (this.ctx) void this.ctx.suspend(); };

  constructor() {
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('pagehide', this.onHide);
  }

  unlock(): void {
    if (this.unlocked) { if (this.ctx?.state !== 'running') void this.ctx?.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    Object.assign(comp.threshold, { value: -14 }); Object.assign(comp.knee, { value: 18 });
    Object.assign(comp.ratio, { value: 4 }); comp.connect(ctx.destination);
    const sfx = ctx.createGain(); sfx.gain.value = this.muted ? 0 : SFX_VOL; sfx.connect(comp);
    const mus = ctx.createGain(); mus.gain.value = this.muted ? 0 : MUSIC_VOL; mus.connect(comp);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.ctx = ctx; this.sfxGain = sfx; this.musicGain = mus; this.noiseBuf = buf; this.unlocked = true;
    void ctx.resume();
    if (!this.musicStarted) { this.musicStarted = true; void this.renderScore(); }
  }

  private async renderScore(): Promise<void> {
    if (!this.ctx || !this.musicGain) return;
    const OC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OC) return;
    const beat = 60 / 82; const loopLen = 64 * beat; const sr = 24000;
    const oc = new OC(2, Math.ceil((loopLen + 2.5) * sr), sr);
    const bus = oc.createGain(); bus.gain.value = 0.72;
    const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    bus.connect(lp).connect(oc.destination);
    const delay = oc.createDelay(1.2); delay.delayTime.value = beat * 0.75;
    const fb = oc.createGain(); fb.gain.value = 0.34;
    const dg = oc.createGain(); dg.gain.value = 0.28;
    bus.connect(dg).connect(delay); delay.connect(fb).connect(delay); delay.connect(lp);

    const note = (midi: number, t: number, d: number, v: number, type: OscillatorType, pan = 0) => {
      const o = oc.createOscillator(); const g = oc.createGain(); const p = oc.createStereoPanner();
      o.type = type; o.frequency.value = MIDI_HZ(midi); p.pan.value = pan;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0004, t + d);
      o.connect(g).connect(p).connect(bus); o.start(t); o.stop(t + d + 0.04);
    };
    const pad = (midi: number, t: number, d: number, v: number) => {
      const o = oc.createOscillator(); const g = oc.createGain();
      o.type = 'triangle'; o.frequency.value = MIDI_HZ(midi);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(bus); o.start(t); o.stop(t + d + 0.05);
    };
    const chords = [
      [50, 57, 60, 64], [48, 55, 59, 62], [46, 53, 57, 60], [45, 52, 57, 62],
      [50, 57, 60, 65], [53, 60, 64, 67], [48, 55, 60, 64], [45, 52, 57, 60],
    ];
    for (let rep = 0; rep < 2; rep++) chords.forEach((ch, idx) => {
      const t = (rep * 32 + idx * 4) * beat;
      note(ch[0] - 12, t, beat * 3.6, 0.24, 'sine', 0);
      ch.forEach((m) => pad(m, t, beat * 4.2, 0.032));
      [0, 2, 1, 3, 2, 1, 3, 2].forEach((ci, st) => note(ch[ci] + 12, t + st * beat * 0.5, beat * 0.9, st % 4 === 0 ? 0.08 : 0.055, 'sine', st % 2 ? 0.38 : -0.38));
    });
    try {
      const rendered = await oc.startRendering();
      if (!this.ctx || !this.musicGain) return;
      const src = this.ctx.createBufferSource(); src.buffer = rendered; src.loop = true; src.loopEnd = loopLen;
      src.connect(this.musicGain); src.start();
    } catch { /* interrupted on teardown */ }
  }

  private duck(amt = 0.35, hold = 0.85): void {
    if (!this.ctx || !this.musicGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(MUSIC_VOL * amt, now, 0.03);
    this.musicGain.gain.setTargetAtTime(MUSIC_VOL, now + hold, 0.38);
  }
  private vib(p: number | number[]): void { if (!this.muted && navigator.vibrate) try { navigator.vibrate(p); } catch { /* noop */ } }
  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', delay = 0, atk = 0.005): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxGain); o.start(t); o.stop(t + dur + 0.03);
  }
  private hiss(f0: number, f1: number, dur: number, vol: number, q = 1.2, type: BiquadFilterType = 'bandpass', delay = 0, atk = 0.006): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfxGain); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }
  private bell(freq: number, delay = 0, vol = 0.12, dur = 0.72): void {
    this.tone(freq, freq, dur, vol, 'sine', delay);
    this.tone(freq * 2.76, freq * 2.76, dur * 0.36, vol * 0.3, 'sine', delay);
    this.tone(freq * 5.4, freq * 5.4, dur * 0.16, vol * 0.12, 'sine', delay);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(muted ? 0 : SFX_VOL, now, 0.03);
    this.musicGain.gain.setTargetAtTime(muted ? 0 : MUSIC_VOL, now, 0.08);
  }
  isMuted(): boolean { return this.muted; }
  playFootstep(): void {
    const v = 0.88 + Math.random() * 0.24;
    this.tone(125 * v, 62 * v, 0.065, 0.09, 'sine');
    this.hiss(1600 * v, 720 * v, 0.045, 0.06, 2.2, 'bandpass', 0.008);
  }
  playVisitorGreet(): void {
    this.bell(659.25, 0, 0.09, 0.55); this.bell(880.0, 0.09, 0.085, 0.65);
    this.hiss(4800, 7600, 0.22, 0.03, 1.0, 'highpass', 0.04);
  }
  playTradeFx(kind: TradeFxKind): void {
    if (kind === 'gold') {
      this.bell(1480, 0, 0.11, 0.42); this.bell(1975, 0.055, 0.1, 0.46); this.bell(2637, 0.11, 0.09, 0.58);
      this.hiss(5500, 8200, 0.16, 0.05, 1.2, 'highpass', 0.02); this.vib(16);
    } else if (kind === 'trust') {
      this.duck(0.5, 0.7);
      [523.25, 659.25, 783.99, 1174.66].forEach((f, i) => this.bell(f, i * 0.065, 0.095, 0.82));
      this.hiss(6000, 9500, 0.4, 0.035, 0.9, 'highpass', 0.08, 0.05); this.vib([12, 24, 16]);
    } else {
      this.duck(0.4, 0.75);
      this.tone(165, 58, 0.24, 0.26, 'triangle'); this.hiss(980, 320, 0.22, 0.16, 2.0, 'bandpass', 0.01);
      this.tone(122, 48, 0.28, 0.18, 'sawtooth', 0.06); this.vib([28, 20, 36]);
    }
  }
  setMood(mood: TimeMood): void {
    this.duck(0.3, 1.0);
    if (mood === 'midnight') {
      this.hiss(1800, 420, 0.65, 0.09, 1.4, 'bandpass', 0, 0.08);
      this.bell(587.3, 0, 0.09, 0.9); this.bell(440.0, 0.11, 0.09, 1.0); this.bell(293.66, 0.22, 0.1, 1.2);
    } else if (mood === 'dawn') {
      this.hiss(600, 3400, 0.62, 0.08, 1.1, 'bandpass', 0, 0.1);
      [392.0, 493.88, 587.33, 783.99].forEach((f, i) => this.bell(f, i * 0.075, 0.085, 1.0));
    } else {
      this.hiss(900, 1900, 0.42, 0.06, 1.2, 'bandpass', 0, 0.06);
      this.bell(440.0, 0, 0.085, 0.85); this.bell(659.25, 0.09, 0.085, 0.95);
    }
    this.vib(14);
  }
  dispose(): void {
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('pagehide', this.onHide);
    if (this.ctx) { void this.ctx.close(); this.ctx = null; }
    this.sfxGain = this.musicGain = null;
  }
}
