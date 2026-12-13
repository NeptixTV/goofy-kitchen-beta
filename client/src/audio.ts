// Original procedural music + synthesized sound effects (Web Audio API). No external audio files.
type TrackName = 'menu' | 'kitchen' | 'stress' | 'boss' | 'fun' | 'loading' | 'results';

interface TrackDef {
  bpm: number; root: number; minor: boolean; prog: number[]; swing: number;
  lead: 'marimba' | 'whistle' | 'pluck' | 'bell'; drums: 'soft' | 'bouncy' | 'drive' | 'boss' | 'none'; bassPat: number[]; seed: number; pad?: boolean;
}
const TRACKS: Record<TrackName, TrackDef> = {
  menu: { bpm: 104, root: 60, minor: false, prog: [0, 5, 3, 4], swing: 0.18, lead: 'marimba', drums: 'soft', bassPat: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], seed: 7 },
  kitchen: { bpm: 118, root: 65, minor: false, prog: [0, 3, 1, 4], swing: 0.12, lead: 'pluck', drums: 'bouncy', bassPat: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1], seed: 21 },
  stress: { bpm: 140, root: 57, minor: true, prog: [0, 5, 2, 6], swing: 0, lead: 'pluck', drums: 'drive', bassPat: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1], seed: 33 },
  boss: { bpm: 128, root: 62, minor: true, prog: [0, 3, 4, 0], swing: 0, lead: 'bell', drums: 'boss', bassPat: [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1], seed: 48 },
  fun: { bpm: 124, root: 67, minor: false, prog: [0, 4, 5, 3], swing: 0.14, lead: 'whistle', drums: 'bouncy', bassPat: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0], seed: 55 },
  loading: { bpm: 92, root: 62, minor: false, prog: [0, 3, 5, 4], swing: 0.2, lead: 'bell', drums: 'none', bassPat: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], seed: 3, pad: true },
  results: { bpm: 110, root: 64, minor: false, prog: [0, 3, 4, 0], swing: 0.15, lead: 'marimba', drums: 'soft', bassPat: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0], seed: 77 },
};
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Build an 8-bar melody (16 steps per bar), deterministic per track. */
function makeMelody(def: TrackDef): (number | null)[][] {
  const r = rng(def.seed);
  const scale = def.minor ? MINOR : MAJOR;
  const rhythms = [
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0], [1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0],
    [0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  ];
  const motifA = rhythms[Math.floor(r() * rhythms.length)], motifB = rhythms[Math.floor(r() * rhythms.length)];
  const bars: (number | null)[][] = [];
  let deg = 2;
  for (let b = 0; b < 8; b++) {
    const chord = def.prog[b % 4];
    const rh = b % 4 === 3 ? [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : b % 2 ? motifB : motifA;
    const bar: (number | null)[] = [];
    for (let s = 0; s < 16; s++) {
      if (!rh[s]) { bar.push(null); continue; }
      const chordTones = [chord, chord + 2, chord + 4];
      if (s === 0 || r() < 0.55) deg = chordTones[Math.floor(r() * 3)] + (r() < 0.3 ? 7 : 0);
      else deg += r() < 0.5 ? 1 : -1;
      deg = Math.max(-2, Math.min(11, deg));
      const oct = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7;
      bar.push(def.root + 12 + oct * 12 + scale[d]);
    }
    bars.push(bar);
  }
  return bars;
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode; private musicBus!: GainNode; private sfxBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private track: TrackName | null = null; private trackGain: GainNode | null = null;
  private melody: (number | null)[][] = [];
  private step = 0; private nextTime = 0; private timer: number | null = null;
  private vol = { master: 0.9, music: 0.55, sfx: 0.8, mute: false };
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode }>();
  private lastPlay = new Map<string, number>();
  private wantedTrack: TrackName | null = null;
  intensity = 0; // 0..1, pushes tempo/hats in kitchen music

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain(); this.master.connect(comp);
    this.musicBus = this.ctx.createGain(); this.musicBus.connect(this.master);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.wantedTrack) { const w = this.wantedTrack; this.wantedTrack = null; this.music(w); }
  }

  setVolumes(v: { master: number; music: number; sfx: number; mute: boolean }) { this.vol = { ...v }; this.applyVolumes(); }
  private applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.vol.mute ? 0 : this.vol.master;
    this.master.gain.setTargetAtTime(m, now, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.5, now, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, now, 0.05);
  }

  // ---------------------------------------------------------------- music
  music(name: TrackName | null) {
    if (!this.ctx) { this.wantedTrack = name; return; }
    if (name === this.track) return;
    const ctx = this.ctx;
    if (this.trackGain) { const g = this.trackGain; g.gain.setTargetAtTime(0, ctx.currentTime, 0.25); setTimeout(() => g.disconnect(), 1500); }
    this.track = name;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (!name) { this.trackGain = null; return; }
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, 0.4); g.connect(this.musicBus);
    this.trackGain = g;
    this.melody = makeMelody(TRACKS[name]);
    this.step = 0; this.nextTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private schedule() {
    if (!this.ctx || !this.track || !this.trackGain) return;
    const def = TRACKS[this.track];
    const bpm = def.bpm * (this.track === 'kitchen' ? 1 + this.intensity * 0.08 : 1);
    const stepDur = 60 / bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      const s = this.step % 16, bar = Math.floor(this.step / 16) % 8;
      const sw = s % 2 === 1 ? def.swing * stepDur : 0;
      this.playStep(def, bar, s, this.nextTime + sw, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private playStep(def: TrackDef, bar: number, s: number, t: number, sd: number) {
    const out = this.trackGain!;
    const scale = def.minor ? MINOR : MAJOR;
    const chordDeg = def.prog[bar % 4];
    const chordNote = (k: number) => { const d = chordDeg + k * 2; return def.root + Math.floor(d / 7) * 12 + scale[d % 7]; };
    // pad / chords
    if (s === 0) {
      const dur = sd * 16;
      for (let k = 0; k < 3; k++) this.tone(out, 'sine', midi(chordNote(k)), t, dur * 0.95, def.pad ? 0.05 : 0.035, 0.08, dur * 0.4, 0.004);
      if (def.pad) this.tone(out, 'triangle', midi(chordNote(0) + 12), t, dur, 0.02, 0.6, dur * 0.4);
    }
    if (!def.pad && (s === 4 || s === 12) && def.drums !== 'soft') {
      for (let k = 0; k < 3; k++) this.tone(out, 'triangle', midi(chordNote(k) + 12), t, sd * 1.4, 0.022, 0.005, sd * 1.2);
    }
    // bass
    if (def.bassPat[s]) {
      const n = def.root - 24 + scale[chordDeg % 7] + (s === 14 && def.drums !== 'none' ? 7 : 0) + (chordDeg >= 7 ? 12 : 0);
      this.tone(out, 'triangle', midi(n), t, sd * 1.6, 0.16, 0.005, sd * 1.5, 0, 900);
    }
    // melody
    const note = this.melody[bar][s];
    if (note != null) this.lead(out, def.lead, midi(note), t, sd);
    // drums
    const dk = def.drums;
    if (dk === 'none') return;
    const kick = dk === 'drive' ? s % 4 === 0 : dk === 'boss' ? [0, 3, 8, 10, 11].includes(s) : dk === 'bouncy' ? [0, 6, 8, 11].includes(s) : [0, 8].includes(s);
    const snare = s === 4 || s === 12;
    const hat = dk === 'soft' ? s % 4 === 2 : s % 2 === 0 || (this.intensity > 0.5 && dk !== 'boss');
    if (kick) this.kick(out, t, dk === 'soft' ? 0.35 : 0.55);
    if (snare) dk === 'soft' ? this.rim(out, t) : this.snare(out, t, dk === 'drive' || dk === 'boss' ? 0.32 : 0.24);
    if (hat) this.hat(out, t, s % 4 === 2 ? 0.06 : 0.035);
    if (dk === 'bouncy' && s === 15 && bar % 2) this.rim(out, t);
  }

  private tone(out: AudioNode, type: OscillatorType, f: number, t: number, dur: number, vol: number, att = 0.005, rel = 0.1, detune = 0, lp = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = (Math.random() - 0.5) * 1200 * detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setTargetAtTime(0, t + Math.max(att, dur - rel), rel / 3 + 0.01);
    let node: AudioNode = o;
    if (lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; o.connect(f2); node = f2; }
    node.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.6);
  }
  private lead(out: AudioNode, kind: TrackDef['lead'], f: number, t: number, sd: number) {
    const ctx = this.ctx!;
    if (kind === 'marimba') {
      this.tone(out, 'sine', f, t, sd * 2.2, 0.11, 0.002, sd * 2);
      this.tone(out, 'sine', f * 4, t, sd * 0.5, 0.025, 0.001, sd * 0.4);
    } else if (kind === 'bell') {
      this.tone(out, 'sine', f, t, sd * 4, 0.07, 0.002, sd * 3.5);
      this.tone(out, 'sine', f * 2.76, t, sd * 1.4, 0.025, 0.001, sd);
    } else if (kind === 'whistle') {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 6; const lg = ctx.createGain(); lg.gain.value = f * 0.012; lfo.connect(lg); lg.connect(o.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.02); g.gain.setTargetAtTime(0, t + sd * 1.5, 0.05);
      o.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + sd * 2 + 0.3); lfo.stop(t + sd * 2 + 0.3);
    } else {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(f * 6, t); flt.frequency.exponentialRampToValueAtTime(f * 1.2, t + sd * 1.5); flt.Q.value = 4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.003); g.gain.setTargetAtTime(0, t + 0.01, sd * 0.6);
      o.connect(flt); flt.connect(g); g.connect(out); o.start(t); o.stop(t + sd * 3);
    }
  }
  private noise(out: AudioNode, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1, decay = dur) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    return { src, f, g };
  }
  private kick(out: AudioNode, t: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.32);
  }
  private snare(out: AudioNode, t: number, vol: number) {
    this.noise(out, t, 0.18, vol, 'bandpass', 1800, 0.8, 0.16);
    this.tone(out, 'triangle', 190, t, 0.08, vol * 0.5, 0.001, 0.06);
  }
  private rim(out: AudioNode, t: number) { this.tone(out, 'square', 820, t, 0.03, 0.05, 0.001, 0.02, 0, 2400); this.noise(out, t, 0.04, 0.06, 'highpass', 3000, 1, 0.03); }
  private hat(out: AudioNode, t: number, vol: number) { this.noise(out, t, 0.05, vol, 'highpass', 7500, 0.7, 0.045); }

  // ---------------------------------------------------------------- sound effects
  sfx(name: string, vol = 1, pitch = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const last = this.lastPlay.get(name) ?? 0;
    if (now - last < 0.035) return;
    this.lastPlay.set(name, now);
    const o = this.sfxBus, t = now + 0.005, p = pitch * (0.96 + Math.random() * 0.08);
    const sweep = (type: OscillatorType, f0: number, f1: number, dur: number, v: number, delay = 0) => {
      const ctx = this.ctx!;
      const os = ctx.createOscillator(); os.type = type; os.frequency.setValueAtTime(f0 * p, t + delay); os.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * p), t + delay + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(v * vol, t + delay + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + delay + dur);
      os.connect(g); g.connect(o); os.start(t + delay); os.stop(t + delay + dur + 0.05);
    };
    const notes = (seq: number[], step: number, type: OscillatorType = 'sine', v = 0.18, len = 0.25) =>
      seq.forEach((n, i) => { this.tone(o, type, midi(n) * p, t + i * step, len, v * vol, 0.003, len * 0.8); if (type === 'sine') this.tone(o, 'sine', midi(n) * 3 * p, t + i * step, len * 0.4, v * 0.15 * vol, 0.002, len * 0.3); });
    switch (name) {
      case 'click': sweep('sine', 900, 600, 0.06, 0.12); break;
      case 'hover': sweep('sine', 1300, 1500, 0.03, 0.03); break;
      case 'back': sweep('sine', 600, 380, 0.08, 0.12); break;
      case 'open': notes([72, 79], 0.05, 'sine', 0.1, 0.12); break;
      case 'pickup': sweep('sine', 420, 820, 0.09, 0.2); sweep('triangle', 840, 1640, 0.05, 0.05); break;
      case 'place': sweep('sine', 520, 260, 0.08, 0.2); this.noise(o, t, 0.05, 0.06 * vol, 'lowpass', 900, 1, 0.04); break;
      case 'drop': sweep('sine', 300, 120, 0.12, 0.2); this.noise(o, t, 0.08, 0.08 * vol, 'lowpass', 600, 1, 0.07); break;
      case 'chop': this.noise(o, t, 0.06, 0.4 * vol, 'bandpass', 2600 * p, 2.2, 0.05); sweep('square', 240, 120, 0.04, 0.05); break;
      case 'chopdone': notes([79, 84], 0.06, 'sine', 0.14, 0.15); break;
      case 'stir': this.noise(o, t, 0.22, 0.09 * vol, 'bandpass', 700 * p, 3, 0.2); break;
      case 'toss': this.noise(o, t, 0.18, 0.18 * vol, 'highpass', 2600, 0.7, 0.16); sweep('sine', 300, 700, 0.12, 0.05); break;
      case 'wash': this.noise(o, t, 0.2, 0.12 * vol, 'bandpass', 1400 * p, 1.5, 0.18); sweep('sine', 900, 1400, 0.05, 0.03, 0.05); break;
      case 'washdone': notes([84, 88], 0.05, 'sine', 0.08, 0.12); break;
      case 'serve': notes([72, 76, 79, 84], 0.07, 'sine', 0.2, 0.3); notes([88], 0.0, 'triangle', 0.05, 0.4); break;
      case 'coin': notes([88, 95], 0.06, 'square', 0.04, 0.12); break;
      case 'wrong': sweep('sawtooth', 220, 150, 0.25, 0.08); sweep('sawtooth', 210, 140, 0.25, 0.06, 0.12); break;
      case 'expire': notes([64, 60, 55], 0.12, 'triangle', 0.12, 0.25); break;
      case 'order': notes([84, 91], 0.08, 'sine', 0.12, 0.35); break;
      case 'ready': notes([81, 88], 0.07, 'sine', 0.12, 0.25); break;
      case 'warn': notes([86, 86], 0.14, 'square', 0.035, 0.08); break;
      case 'burn': this.noise(o, t, 0.6, 0.25 * vol, 'lowpass', 900, 1, 0.55); sweep('sawtooth', 120, 60, 0.4, 0.06); break;
      case 'fire': this.noise(o, t, 0.9, 0.3 * vol, 'bandpass', 600, 0.6, 0.85); sweep('sine', 80, 200, 0.4, 0.15); break;
      case 'extinguish': this.noise(o, t, 0.5, 0.25 * vol, 'highpass', 2000, 0.5, 0.45); notes([76, 84], 0.08, 'sine', 0.06, 0.15); break;
      case 'throw': this.noise(o, t, 0.2, 0.18 * vol, 'bandpass', 1800, 1, 0.18); sweep('sine', 500, 1100, 0.15, 0.05); break;
      case 'land': sweep('sine', 260, 90, 0.1, 0.2); break;
      case 'bump': sweep('sine', 180, 520, 0.12, 0.3); sweep('triangle', 520, 180, 0.2, 0.15, 0.06); break;
      case 'dash': this.noise(o, t, 0.2, 0.15 * vol, 'bandpass', 900, 0.8, 0.18); break;
      case 'trash': this.noise(o, t, 0.25, 0.2 * vol, 'lowpass', 500, 1, 0.22); sweep('sine', 200, 70, 0.2, 0.12); break;
      case 'pour': this.noise(o, t, 0.3, 0.12 * vol, 'bandpass', 900, 2, 0.28); break;
      case 'countdown': notes([72], 0, 'square', 0.06, 0.15); break;
      case 'go': notes([84, 91], 0.0, 'square', 0.06, 0.4); notes([79], 0, 'sine', 0.2, 0.4); break;
      case 'whistle': sweep('sine', 2000, 2400, 0.25, 0.12); sweep('sine', 2400, 1800, 0.3, 0.12, 0.25); break;
      case 'star': notes([84, 88, 91, 96], 0.05, 'sine', 0.14, 0.3); break;
      case 'levelup': notes([72, 76, 79, 84, 88, 91], 0.06, 'square', 0.05, 0.25); notes([60, 67, 72], 0.0, 'sine', 0.15, 0.8); break;
      case 'chaos': notes([60, 66, 60, 66], 0.1, 'sawtooth', 0.05, 0.12); break;
      case 'take': notes([79, 83], 0.06, 'sine', 0.12, 0.15); break;
      case 'reject': sweep('square', 200, 160, 0.1, 0.05); break;
      case 'respawn': notes([67, 74, 79], 0.05, 'triangle', 0.08, 0.15); break;
      case 'join': notes([67, 72, 76], 0.07, 'sine', 0.12, 0.2); break;
      case 'leave': notes([76, 72, 67], 0.07, 'sine', 0.1, 0.2); break;
      case 'chat': sweep('sine', 1200, 1500, 0.05, 0.08); break;
      case 'buy': notes([76, 81, 88], 0.05, 'square', 0.04, 0.12); this.sfx('coin'); break;
      case 'emote': notes([72, 79, 84], 0.04, 'sine', 0.12, 0.2); break;
    }
  }

  /** looping ambient sounds with intensity 0..1 (sizzle, fire, extinguisher spray) */
  loop(name: 'sizzle' | 'fire' | 'spray' | 'boil', level: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    let l = this.loops.get(name);
    if (!l && level > 0.01) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const filter = ctx.createBiquadFilter();
      if (name === 'sizzle') { filter.type = 'highpass'; filter.frequency.value = 4200; }
      else if (name === 'fire') { filter.type = 'lowpass'; filter.frequency.value = 700; }
      else if (name === 'boil') { filter.type = 'bandpass'; filter.frequency.value = 400; filter.Q.value = 2; }
      else { filter.type = 'bandpass'; filter.frequency.value = 2400; filter.Q.value = 0.5; }
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter); filter.connect(gain); gain.connect(this.sfxBus);
      src.start();
      l = { src, gain, filter };
      this.loops.set(name, l);
    }
    if (!l) return;
    const max = name === 'sizzle' ? 0.05 : name === 'fire' ? 0.28 : name === 'boil' ? 0.08 : 0.18;
    l.gain.gain.setTargetAtTime(Math.min(1, level) * max, this.ctx.currentTime, 0.12);
  }
  stopLoops() { for (const name of this.loops.keys()) this.loop(name as any, 0); }
}

export const audio = new AudioEngine();
export type { TrackName };
