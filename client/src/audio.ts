// Original music and sound effects, all synthesised live with the Web Audio API (no audio files, no
// licences needed). Music: little bistro band (accordion, e-piano, upright bass, tuba, vibraphone,
// brushes) playing composed chord progressions with generated, phrase-shaped melodies. Effects:
// layered "foley" (knife on wood, service bell, sizzle with crackle, bubbling pot, sad trombone …).
type TrackName = 'menu' | 'kitchen' | 'stress' | 'boss' | 'fun' | 'loading' | 'results';

type Keys = 'epiano' | 'piano' | 'pizz' | 'accordion' | 'musicbox';
type Lead = 'accordion' | 'vibes' | 'whistle' | 'clarinet' | 'glock';
type Bass = 'upright' | 'walk' | 'tuba' | 'synth' | 'tango';
type Drums = 'brush' | 'bossa' | 'drive' | 'tango' | 'polka' | 'none';
type Comp = 'bossa' | 'swing' | 'stabs' | 'tango' | 'offbeat' | 'arp' | 'pad';

interface Chord { r: number; t: number[] }
interface TrackDef {
  bpm: number; swing: number; root: number; minor: boolean; chords: Chord[];
  keys: Keys; comp: Comp; lead: Lead; bass: Bass; drums: Drums; seed: number; leadOct?: number;
}
const C = (r: number, q: string): Chord => ({ r, t: ({ maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], m: [0, 3, 7], maj: [0, 4, 7], dim: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9] } as Record<string, number[]>)[q] });

const TRACKS: Record<TrackName, TrackDef> = {
  // F major bossa: Fmaj7 Dm7 Gm7 C7 | Am7 D7 Gm7 C7
  menu: { bpm: 100, swing: 0.1, root: 53, minor: false, keys: 'epiano', comp: 'bossa', lead: 'vibes', bass: 'upright', drums: 'bossa', seed: 11,
    chords: [C(0, 'maj7'), C(9, 'm7'), C(2, 'm7'), C(7, '7'), C(4, 'm7'), C(9, '7'), C(2, 'm7'), C(7, '7')] },
  // G major swing with a musette accordion: Gmaj7 Em7 Am7 D7 | Bm7 E7 Am7 D7
  kitchen: { bpm: 122, swing: 0.2, root: 55, minor: false, keys: 'piano', comp: 'swing', lead: 'accordion', bass: 'walk', drums: 'brush', seed: 23,
    chords: [C(0, 'maj7'), C(9, 'm7'), C(2, 'm7'), C(7, '7'), C(4, 'm7'), C(9, '7'), C(2, 'm7'), C(7, '7')] },
  // A minor, driving: Am F Dm E7 | Am F Bm7b5 E7
  stress: { bpm: 144, swing: 0, root: 57, minor: true, keys: 'pizz', comp: 'stabs', lead: 'clarinet', bass: 'synth', drums: 'drive', seed: 37,
    chords: [C(0, 'm'), C(8, 'maj'), C(5, 'm'), C(7, '7'), C(0, 'm'), C(8, 'maj'), C(2, 'm7b5'), C(7, '7')] },
  // D minor tango: Dm Dm A7 A7 | Gm Dm A7 Dm
  boss: { bpm: 120, swing: 0, root: 50, minor: true, keys: 'piano', comp: 'tango', lead: 'accordion', bass: 'tango', drums: 'tango', seed: 41,
    chords: [C(0, 'm'), C(0, 'm6'), C(7, '7'), C(7, '7'), C(5, 'm'), C(0, 'm'), C(7, '7'), C(0, 'm')] },
  // C major polka with tuba: C G7 G7 C | C F G7 C
  fun: { bpm: 132, swing: 0, root: 48, minor: false, keys: 'accordion', comp: 'offbeat', lead: 'whistle', bass: 'tuba', drums: 'polka', seed: 59,
    chords: [C(0, 'maj'), C(7, '7'), C(7, '7'), C(0, 'maj'), C(0, 'maj'), C(5, 'maj'), C(7, '7'), C(0, 'maj')] },
  // music box lullaby while loading: Ebmaj7 Cm7 Abmaj7 Bb7
  loading: { bpm: 84, swing: 0.15, root: 51, minor: false, keys: 'musicbox', comp: 'arp', lead: 'glock', bass: 'upright', drums: 'none', seed: 5,
    chords: [C(0, 'maj7'), C(9, 'm7'), C(5, 'maj7'), C(7, '7'), C(0, 'maj7'), C(9, 'm7'), C(5, 'maj7'), C(7, '7')] },
  // happy jazz for the results: Cmaj7 A7 Dm7 G7
  results: { bpm: 112, swing: 0.22, root: 48, minor: false, keys: 'epiano', comp: 'swing', lead: 'vibes', bass: 'walk', drums: 'brush', seed: 71,
    chords: [C(0, 'maj7'), C(9, '7'), C(2, 'm7'), C(7, '7'), C(4, 'm7'), C(9, '7'), C(2, 'm7'), C(7, '7')] },
};
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10, 11]; // harmonic touch: raised 7th for the dominant
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ melody: phrase A A' B A''
interface MNote { s: number; len: number; n: number }
const RHYTHMS: [number, number][][] = [ // 2-bar motifs: [step, length] in 16ths
  [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4], [16, 2], [18, 2], [20, 2], [22, 2], [24, 8]],
  [[0, 3], [3, 3], [6, 2], [8, 4], [12, 4], [16, 4], [20, 2], [22, 2], [24, 8]],
  [[2, 2], [4, 2], [6, 2], [8, 6], [14, 2], [16, 2], [18, 2], [20, 4], [24, 6]],
  [[0, 4], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4], [16, 6], [22, 2], [24, 8]],
  [[0, 2], [4, 2], [6, 2], [8, 2], [12, 2], [14, 2], [16, 2], [20, 2], [22, 2], [24, 8]],
  [[0, 6], [6, 2], [8, 4], [12, 2], [14, 2], [16, 8], [26, 2], [28, 2], [30, 2]],
];
function makeMelody(def: TrackDef): MNote[][] {
  const r = rng(def.seed);
  const scale = def.minor ? MINOR : MAJOR;
  const lo = def.root + 12 + (def.leadOct ?? 0) * 12, hi = lo + 19;
  const allowed = (bar: number, strong: boolean) => {
    const ch = def.chords[bar % 8];
    const set: number[] = [];
    for (let n = lo - 2; n <= hi + 2; n++) {
      const pc = (((n - def.root) % 12) + 12) % 12;
      const inChord = ch.t.some((iv) => (ch.r + iv) % 12 === pc);
      if (strong ? inChord : inChord || scale.includes(pc)) set.push(n);
    }
    return set;
  };
  const snap = (n: number, set: number[]) => set.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), set[0]);
  const rA = RHYTHMS[Math.floor(r() * RHYTHMS.length)], rB = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
  // contour as relative steps, reused for the A phrases so the tune is recognisable
  const contourA = rA.map(() => (r() < 0.65 ? (r() < 0.5 ? 1 : -1) : (r() < 0.5 ? 2 : -3)));
  const contourB = rB.map(() => (r() < 0.6 ? (r() < 0.5 ? 1 : -1) : (r() < 0.5 ? 3 : -2)));
  const bars: MNote[][] = Array.from({ length: 8 }, () => []);
  const phrase = (startBar: number, rh: [number, number][], contour: number[], startNote: number, end: boolean) => {
    let n = startNote;
    rh.forEach(([s, len], i) => {
      const bar = startBar + Math.floor(s / 16), st = s % 16;
      const strong = st % 4 === 0;
      n = snap(n + contour[i] * 2, allowed(bar, strong));
      let L = len;
      if (end && i === rh.length - 1) { n = snap(def.root + 12, allowed(bar, true)); L = Math.max(len, 8); }
      bars[bar].push({ s: st, len: L, n });
    });
  };
  const start = snap(def.root + 16, allowed(0, true));
  phrase(0, rA, contourA, start, false);
  phrase(2, rA, contourA, snap(start + 2, allowed(2, true)), false);
  phrase(4, rB, contourB, snap(start + 5, allowed(4, true)), false);
  phrase(6, rA, contourA.map((c, i) => (i > contourA.length - 3 ? -1 : c)), start, true);
  return bars;
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode; private musicBus!: GainNode; private sfxBus!: GainNode;
  private verb!: ConvolverNode; private sfxSend!: GainNode;
  private noiseBuf!: AudioBuffer;
  private loopBufs: Partial<Record<'sizzle' | 'fire' | 'spray' | 'boil', AudioBuffer>> = {};
  private track: TrackName | null = null; private trackGain: GainNode | null = null;
  private parts: Record<'keys' | 'bass' | 'lead' | 'drums', AudioNode> | null = null;
  private melody: MNote[][] = [];
  private step = 0; private nextTime = 0; private timer: number | null = null;
  private vol = { master: 0.9, music: 0.55, sfx: 0.8, mute: false };
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
  private lastPlay = new Map<string, number>();
  private wantedTrack: TrackName | null = null;
  intensity = 0; // 0..1, pushes tempo and percussion in the kitchen music

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.25;
    comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.connect(comp);
    // a small warm room for everything
    this.verb = ctx.createConvolver(); this.verb.buffer = this.makeImpulse(1.9);
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.9; this.verb.connect(verbOut); verbOut.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
    const mSend = ctx.createGain(); mSend.gain.value = 0.28; this.musicBus.connect(mSend); mSend.connect(this.verb);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.sfxSend = ctx.createGain(); this.sfxSend.gain.value = 0.12; this.sfxBus.connect(this.sfxSend); this.sfxSend.connect(this.verb);
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.wantedTrack) { const w = this.wantedTrack; this.wantedTrack = null; this.music(w); }
  }

  private makeImpulse(sec: number) {
    const ctx = this.ctx!, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        lp += ((Math.random() * 2 - 1) - lp) * (0.55 - k * 0.4); // darker tail
        d[i] = lp * Math.pow(1 - k, 2.6) * (i < 90 ? i / 90 : 1);
      }
    }
    return b;
  }

  setVolumes(v: { master: number; music: number; sfx: number; mute: boolean }) { this.vol = { ...v }; this.applyVolumes(); }
  private applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.mute ? 0 : this.vol.master, now, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.55, now, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, now, 0.05);
  }

  // ================================================================ music
  music(name: TrackName | null) {
    if (!this.ctx) { this.wantedTrack = name; return; }
    if (name === this.track) return;
    const ctx = this.ctx;
    if (this.trackGain) { const g = this.trackGain; g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => g.disconnect(), 1800); }
    this.track = name;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (!name) { this.trackGain = null; this.parts = null; return; }
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, 0.5); g.connect(this.musicBus);
    const part = (pan: number, vol: number) => { const p = ctx.createStereoPanner(); p.pan.value = pan; const v = ctx.createGain(); v.gain.value = vol; v.connect(p); p.connect(g); return v; };
    this.parts = { keys: part(-0.28, 0.9), bass: part(0.05, 1), lead: part(0.22, 0.95), drums: part(0, 0.9) };
    this.trackGain = g;
    this.melody = makeMelody(TRACKS[name]);
    this.step = 0; this.nextTime = ctx.currentTime + 0.12;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private schedule() {
    if (!this.ctx || !this.track || !this.trackGain) return;
    const def = TRACKS[this.track];
    const bpm = def.bpm * (this.track === 'kitchen' ? 1 + this.intensity * 0.07 : 1);
    const sd = 60 / bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.18) {
      const s = this.step % 16, bar = Math.floor(this.step / 16) % 8, loop = Math.floor(this.step / 128);
      const sw = s % 2 === 1 ? def.swing * sd : 0;
      this.playStep(def, bar, s, this.nextTime + sw, sd, loop);
      this.nextTime += sd;
      this.step++;
    }
  }

  private chordNotes(def: TrackDef, bar: number, base: number) {
    const ch = def.chords[bar % 8];
    // close voicing around `base`
    return ch.t.map((iv) => { let n = def.root + ch.r + iv; while (n < base) n += 12; while (n >= base + 12) n -= 12; return n; }).sort((a, b) => a - b);
  }

  private playStep(def: TrackDef, bar: number, s: number, t: number, sd: number, loop: number) {
    const P = this.parts!;
    const ch = def.chords[bar % 8], next = def.chords[(bar + 1) % 8];
    const rootN = def.root - 12 + ch.r, nextRoot = def.root - 12 + next.r;
    const voicing = this.chordNotes(def, bar, def.root + 3);
    // ---------- keys / comping
    const comp = (len: number, vel: number) => voicing.forEach((n, i) => this.inst(def.keys, P.keys, midi(n), t + i * 0.004, len * sd, vel));
    switch (def.comp) {
      case 'bossa': if ([0, 3, 6, 10, 12].includes(s)) comp(s === 0 ? 3 : 2, s === 0 ? 0.8 : 0.6); break;
      case 'swing': if (s === 0 || s === 6 || (s === 10 && bar % 2)) comp(s === 0 ? 4 : 2, s === 0 ? 0.75 : 0.55); break;
      case 'stabs': if (s % 4 === 2) comp(1, 0.7); break;
      case 'tango': if ([0, 3, 6, 8, 12].includes(s)) comp(1.4, s === 0 || s === 8 ? 0.95 : 0.65); break;
      case 'offbeat': if (s === 4 || s === 12) comp(2, 0.7); break;
      case 'arp': if (s % 2 === 0) { const arp = [...voicing, voicing[0] + 12, voicing[1] + 12]; const n = arp[(s / 2) % arp.length]; this.inst(def.keys, P.keys, midi(n + 12), t, sd * 3, 0.6); } break;
      case 'pad': if (s === 0) comp(16, 0.5); break;
    }
    // ---------- bass
    const fifth = rootN + 7, third = rootN + ch.t[1];
    const approach = nextRoot + (nextRoot > rootN ? -1 : 1);
    let bn: number | null = null, blen = 2, bvel = 0.9;
    switch (def.bass) {
      case 'walk': if (s % 4 === 0) { bn = [rootN, third, fifth, approach][s / 4]; blen = 3.6; } break;
      case 'upright': if (s === 0) { bn = rootN; blen = 5; } else if (s === 6) { bn = fifth; blen = 2; } else if (s === 8) { bn = rootN; blen = 5; } else if (s === 14) { bn = fifth; blen = 2; bvel = 0.7; } break;
      case 'tuba': if (s === 0) { bn = rootN; blen = 3; } else if (s === 8) { bn = fifth - 12; blen = 3; } break;
      case 'synth': if (s % 2 === 0) { bn = s % 8 === 6 ? rootN + 12 : rootN; blen = 1.3; bvel = s % 4 === 0 ? 0.95 : 0.7; } break;
      case 'tango': if ([0, 3, 6, 8, 12, 14].includes(s)) { bn = s === 6 || s === 12 ? fifth : s === 14 ? approach : rootN; blen = 1.6; bvel = s === 0 || s === 8 ? 1 : 0.75; } break;
    }
    if (bn != null) this.inst(def.bass, P.bass, midi(bn), t, blen * sd, bvel);
    // ---------- melody (rests every other loop in the menu so it breathes)
    const quiet = this.track === 'menu' && loop % 2 === 1 && bar < 4;
    if (!quiet) for (const m of this.melody[bar]) if (m.s === s) this.lead(def.lead, P.lead, midi(m.n), t, m.len * sd);
    // ---------- drums
    this.drums(def.drums, P.drums, s, bar, t, sd);
  }

  private drums(kind: Drums, out: AudioNode, s: number, bar: number, t: number, sd: number) {
    const hot = this.intensity;
    switch (kind) {
      case 'none': return;
      case 'brush':
        if (s === 0 || s === 8) this.kick(out, t, 0.32);
        if (s === 4 || s === 12) this.brush(out, t, 0.22, 0.16);
        if (s % 4 === 0) this.ride(out, t, 0.05); else if (s % 4 === 3) this.ride(out, t, 0.03);
        if (s % 2 === 0) this.brush(out, t, 0.035, 0.08);
        if (hot > 0.5 && s % 2 === 1) this.shaker(out, t, 0.03);
        break;
      case 'bossa':
        if (s === 0 || s === 6 || s === 8 || s === 14) this.kick(out, t, 0.3);
        if ([0, 3, 6, 10, 12].includes(s) && bar % 2 === 0) this.clave(out, t, 0.12);
        if ([2, 4, 7, 10].includes(s) && bar % 2 === 1) this.clave(out, t, 0.12);
        this.shaker(out, t, s % 4 === 2 ? 0.05 : 0.025);
        break;
      case 'drive':
        if (s % 4 === 0) this.kick(out, t, 0.6);
        if (s === 4 || s === 12) this.snare(out, t, 0.3);
        this.hat(out, t, s % 2 === 0 ? 0.05 : 0.025 + hot * 0.02);
        if (bar === 7 && s >= 12) this.tom(out, t, 180 - (s - 12) * 25, 0.25);
        break;
      case 'tango':
        if (s === 0 || s === 8) this.kick(out, t, 0.55);
        if ([3, 6, 12].includes(s)) this.tom(out, t, 110, 0.22);
        if (s === 12) this.snare(out, t, 0.22);
        if (bar % 4 === 3 && s >= 13) this.snare(out, t, 0.08 + (s - 13) * 0.05);
        break;
      case 'polka':
        if (s === 0 || s === 8) this.kick(out, t, 0.45);
        if (s === 4 || s === 12) { this.snare(out, t, 0.18); this.hat(out, t, 0.05); }
        if (s % 2 === 0) this.hat(out, t, 0.02);
        if (bar === 7 && s === 14) this.cymbal(out, t, 0.12);
        break;
    }
  }

  // ---------------------------------------------------------------- instruments
  private env(t: number, att: number, peak: number, dec: number, sus = 0, hold = 0) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att);
    if (hold > 0) { g.gain.setTargetAtTime(peak * sus, t + att, dec / 3); g.gain.setTargetAtTime(0, t + att + hold, 0.06); }
    else g.gain.setTargetAtTime(0, t + att, dec / 3);
    return g;
  }
  private osc(type: OscillatorType, f: number, t: number, stop: number, detune = 0) {
    const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
    o.start(t); o.stop(t + stop); return o;
  }
  private lp(f: number, q = 0.7) { const b = this.ctx!.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; return b; }

  private inst(kind: Keys | Bass, out: AudioNode, f: number, t: number, dur: number, vel: number) {
    const ctx = this.ctx!;
    switch (kind) {
      case 'epiano': { // FM electric piano: bell-ish attack that mellows
        const g = this.env(t, 0.004, 0.06 * vel, 1.4); g.connect(out);
        const car = this.osc('sine', f, t, dur + 1.5);
        const mod = this.osc('sine', f, t, dur + 1.5); const mg = ctx.createGain();
        mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.6);
        mod.connect(mg); mg.connect(car.frequency); car.connect(g);
        const tine = this.osc('sine', f * 7, t, 0.2); const tg = this.env(t, 0.001, 0.006 * vel, 0.08); tine.connect(tg); tg.connect(out);
        g.gain.setTargetAtTime(0, t + dur, 0.12);
        break;
      }
      case 'piano': {
        const g = this.env(t, 0.003, 0.05 * vel, 1.1); const f1 = this.lp(f * 8); f1.frequency.setTargetAtTime(f * 2.5, t, 0.25);
        f1.connect(g); g.connect(out);
        [[1, 1, 0], [2, 0.45, 3], [3, 0.2, -4], [4, 0.08, 2]].forEach(([m, a, d]) => { const o = this.osc('triangle', f * m, t, dur + 1.2, d); const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(f1); });
        g.gain.setTargetAtTime(0, t + dur, 0.09);
        break;
      }
      case 'pizz': {
        const g = this.env(t, 0.002, 0.07 * vel, 0.22); const f1 = this.lp(f * 6, 2); f1.frequency.setTargetAtTime(f * 1.5, t, 0.06);
        this.osc('sawtooth', f, t, 0.5).connect(f1); f1.connect(g); g.connect(out);
        break;
      }
      case 'accordion': case 'musicbox': {
        if (kind === 'musicbox') {
          const g = this.env(t, 0.001, 0.05 * vel, 1.6); g.connect(out);
          this.osc('sine', f, t, 2).connect(g);
          const h = this.osc('sine', f * 3.01, t, 0.6); const hg = this.env(t, 0.001, 0.015 * vel, 0.3); h.connect(hg); hg.connect(out);
        } else this.accordion(out, f, t, dur, 0.034 * vel);
        break;
      }
      case 'upright': case 'walk': {
        const g = this.env(t, 0.006, 0.34 * vel, kind === 'walk' ? 0.55 : 0.8); const f1 = this.lp(f * 5, 1.2); f1.frequency.setTargetAtTime(f * 1.6, t, 0.08);
        this.osc('triangle', f, t, dur + 0.8).connect(f1); this.osc('sine', f * 2, t, dur + 0.8).connect(f1);
        f1.connect(g); g.connect(out); g.gain.setTargetAtTime(0, t + dur, 0.07);
        const th = this.noiseHit(out, t, 0.04, 0.05 * vel, 'lowpass', 300, 0.7); void th;
        break;
      }
      case 'tuba': {
        const g = this.env(t, 0.025, 0.2 * vel, 0.4, 0.7, dur * 0.8); const f1 = this.lp(f * 3.5, 1.5);
        const o = this.osc('sawtooth', f * 0.97, t, dur + 0.4); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
        o.connect(f1); f1.connect(g); g.connect(out);
        break;
      }
      case 'synth': {
        const g = this.env(t, 0.003, 0.18 * vel, 0.25); const f1 = this.lp(f * 8, 3); f1.frequency.setTargetAtTime(f * 1.4, t, 0.07);
        this.osc('square', f, t, dur + 0.3).connect(f1); f1.connect(g); g.connect(out); g.gain.setTargetAtTime(0, t + dur, 0.03);
        break;
      }
      case 'tango': {
        const g = this.env(t, 0.004, 0.3 * vel, 0.3); const f1 = this.lp(f * 4, 2); f1.frequency.setTargetAtTime(f * 1.3, t, 0.06);
        this.osc('sawtooth', f, t, dur + 0.3).connect(f1); this.osc('sine', f, t, dur + 0.3).connect(g);
        f1.connect(g); g.connect(out); g.gain.setTargetAtTime(0, t + dur, 0.04);
        break;
      }
    }
  }

  /** musette accordion: three reeds tuned slightly apart give the warm French "wobble" */
  private accordion(out: AudioNode, f: number, t: number, dur: number, vol: number) {
    const g = this.env(t, 0.035, vol, 0.3, 0.85, Math.max(0.05, dur - 0.04));
    const f1 = this.lp(Math.min(4200, f * 6), 1.1);
    [0, -9, 12].forEach((c) => this.osc('sawtooth', f, t, dur + 0.4, c).connect(f1));
    const sq = this.osc('square', f / 2, t, dur + 0.4); const sg = this.ctx!.createGain(); sg.gain.value = 0.35; sq.connect(sg); sg.connect(f1);
    f1.connect(g); g.connect(out);
  }

  private lead(kind: Lead, out: AudioNode, f: number, t: number, dur: number) {
    const ctx = this.ctx!;
    switch (kind) {
      case 'accordion': this.accordion(out, f, t, dur, 0.03); break;
      case 'vibes': {
        const g = this.env(t, 0.002, 0.09, 1.3); g.gain.setTargetAtTime(0, t + Math.max(dur, 0.25), 0.25);
        const trem = ctx.createGain(); trem.gain.value = 1; const lfo = this.osc('sine', 5.2, t, dur + 1.5); const lg = ctx.createGain(); lg.gain.value = 0.28; lfo.connect(lg); lg.connect(trem.gain);
        this.osc('sine', f, t, dur + 1.5).connect(trem); trem.connect(g); g.connect(out);
        const h = this.osc('sine', f * 4, t, 0.3); const hg = this.env(t, 0.001, 0.02, 0.12); h.connect(hg); hg.connect(out);
        break;
      }
      case 'glock': {
        const g = this.env(t, 0.001, 0.05, 1.1); g.connect(out);
        this.osc('sine', f * 2, t, 1.4).connect(g);
        const h = this.osc('sine', f * 2 * 2.76, t, 0.4); const hg = this.env(t, 0.001, 0.015, 0.2); h.connect(hg); hg.connect(out);
        break;
      }
      case 'whistle': {
        const g = this.env(t, 0.03, 0.09, 0.2, 0.9, Math.max(0.05, dur - 0.03)); g.connect(out);
        const o = this.osc('sine', f * 2 * 0.96, t, dur + 0.3); o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.05);
        const lfo = this.osc('sine', 5.5, t, dur + 0.3); const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.03, t + 0.25); lfo.connect(lg); lg.connect(o.frequency);
        o.connect(g);
        const air = this.noiseHit(out, t, dur, 0.006, 'bandpass', f * 2, 6); void air;
        break;
      }
      case 'clarinet': {
        const g = this.env(t, 0.03, 0.045, 0.3, 0.8, Math.max(0.05, dur - 0.03)); const f1 = this.lp(f * 4, 1);
        const o = this.osc('square', f, t, dur + 0.3);
        const lfo = this.osc('sine', 5, t, dur + 0.3); const lg = ctx.createGain(); lg.gain.value = f * 0.006; lfo.connect(lg); lg.connect(o.frequency);
        o.connect(f1); f1.connect(g); g.connect(out);
        break;
      }
    }
  }

  private noiseHit(out: AudioNode, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1, freqTo?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.004, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    return g;
  }
  private kick(out: AudioNode, t: number, vol: number) {
    const o = this.osc('sine', 130, t, 0.35); o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    const g = this.env(t, 0.002, vol, 0.25); o.connect(g); g.connect(out);
    this.noiseHit(out, t, 0.015, vol * 0.15, 'lowpass', 2000);
  }
  private snare(out: AudioNode, t: number, vol: number) {
    this.noiseHit(out, t, 0.17, vol, 'bandpass', 2200, 0.7);
    const o = this.osc('triangle', 200, t, 0.1); o.frequency.exponentialRampToValueAtTime(150, t + 0.08); const g = this.env(t, 0.001, vol * 0.45, 0.07); o.connect(g); g.connect(out);
  }
  private brush(out: AudioNode, t: number, vol: number, dur: number) { this.noiseHit(out, t, dur, vol, 'bandpass', 3800, 0.6, 2600); }
  private ride(out: AudioNode, t: number, vol: number) {
    this.noiseHit(out, t, 0.35, vol, 'highpass', 6500, 0.5);
    [1, 1.47, 2.09].forEach((m) => { const o = this.osc('square', 520 * m * 2.3, t, 0.4); const g = this.env(t, 0.001, vol * 0.05, 0.3); const f = this.lp(9000); o.connect(f); f.connect(g); g.connect(out); });
  }
  private hat(out: AudioNode, t: number, vol: number) { this.noiseHit(out, t, 0.045, vol, 'highpass', 8000, 0.7); }
  private shaker(out: AudioNode, t: number, vol: number) { this.noiseHit(out, t, 0.06, vol, 'bandpass', 6000, 1.2); }
  private clave(out: AudioNode, t: number, vol: number) { const o = this.osc('sine', 2500, t, 0.08); const g = this.env(t, 0.001, vol, 0.04); o.connect(g); g.connect(out); }
  private tom(out: AudioNode, t: number, f: number, vol: number) { const o = this.osc('sine', f * 1.5, t, 0.4); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); const g = this.env(t, 0.002, vol, 0.3); o.connect(g); g.connect(out); }
  private cymbal(out: AudioNode, t: number, vol: number) { this.noiseHit(out, t, 1.2, vol, 'highpass', 5000, 0.4); }

  // ================================================================ sound effects
  /** a struck metal/ceramic object: inharmonic partials with their own decays */
  private bell(out: AudioNode, f: number, t: number, vol: number, dec: number, parts: number[] = [1, 2.32, 4.25, 6.63]) {
    parts.forEach((m, i) => { const o = this.osc('sine', f * m, t, dec + 0.1); const g = this.env(t, 0.001, vol / (1 + i * 1.3), dec / (1 + i * 0.7)); o.connect(g); g.connect(out); });
  }
  private sweep(out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, lpF = 0) {
    const o = this.osc(type, f0, t, dur + 0.05); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    if (lpF) { const f = this.lp(lpF); o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(out);
  }
  /** cartoon trombone note: brassy saw with a wah filter and a little vibrato */
  private bone(out: AudioNode, f: number, t: number, dur: number, vol: number, bend = 0.94) {
    const o = this.osc('sawtooth', f, t, dur + 0.1); o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * bend, t + dur);
    const lfo = this.osc('sine', 7, t, dur + 0.1); const lg = this.ctx!.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.03, t + dur); lfo.connect(lg); lg.connect(o.frequency);
    const fl = this.lp(400, 4); fl.frequency.setValueAtTime(300, t); fl.frequency.linearRampToValueAtTime(1600, t + 0.08); fl.frequency.linearRampToValueAtTime(500, t + dur);
    const g = this.env(t, 0.02, vol, 0.2, 0.9, dur); o.connect(fl); fl.connect(g); g.connect(out);
  }
  private bubbles(out: AudioNode, t: number, n: number, vol: number, f0 = 400, spread = 0.25) {
    for (let i = 0; i < n; i++) { const tt = t + Math.random() * spread, f = f0 * (0.7 + Math.random() * 0.9); this.sweep(out, 'sine', f, f * 2.2, tt, 0.035, vol); }
  }

  sfx(name: string, vol = 1, pitch = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const last = this.lastPlay.get(name) ?? 0;
    if (now - last < 0.035) return;
    this.lastPlay.set(name, now);
    const o = this.ctx.createGain(); o.gain.value = vol; o.connect(this.sfxBus);
    const t = now + 0.005, p = pitch * (0.95 + Math.random() * 0.1);
    const notes = (seq: number[], step: number, v = 0.12, dec = 0.5) => seq.forEach((n, i) => this.bell(o, midi(n) * p, t + i * step, v, dec, [1, 3.01, 5.4]));
    switch (name) {
      // ---- UI: soft wooden taps
      case 'click': this.sweep(o, 'sine', 1150 * p, 700, t, 0.035, 0.16); this.noiseHit(o, t, 0.012, 0.05, 'bandpass', 2600, 2); break;
      case 'hover': this.sweep(o, 'sine', 1700 * p, 1500, t, 0.02, 0.025); break;
      case 'back': this.sweep(o, 'sine', 800 * p, 480, t, 0.05, 0.15); this.noiseHit(o, t, 0.012, 0.04, 'bandpass', 1800, 2); break;
      case 'open': this.noiseHit(o, t, 0.14, 0.05, 'bandpass', 900, 0.8, 2600); this.sweep(o, 'sine', 500 * p, 900, t + 0.06, 0.06, 0.1); break;
      // ---- handling food and plates
      case 'pickup': this.sweep(o, 'sine', 320 * p, 760, t, 0.07, 0.22); this.noiseHit(o, t, 0.03, 0.04, 'highpass', 3000); break;
      case 'place': this.noiseHit(o, t, 0.06, 0.18, 'lowpass', 500, 1); this.sweep(o, 'sine', 210 * p, 120, t, 0.07, 0.18); this.bell(o, 2300 * p, t + 0.005, 0.025, 0.18); break;
      case 'drop': this.noiseHit(o, t, 0.09, 0.22, 'lowpass', 420, 1); this.sweep(o, 'sine', 170 * p, 70, t, 0.12, 0.25); break;
      case 'land': this.noiseHit(o, t, 0.07, 0.16, 'lowpass', 380); this.sweep(o, 'sine', 190 * p, 80, t, 0.09, 0.2); break;
      case 'chop': // knife through veg onto a wooden board
        this.noiseHit(o, t, 0.025, 0.22, 'bandpass', 3800 * p, 1.6);
        this.sweep(o, 'sine', 180 * p, 95, t + 0.008, 0.05, 0.32);
        this.bell(o, 540 * p, t + 0.008, 0.05, 0.06, [1, 2.4]);
        break;
      case 'chopdone': notes([84, 91], 0.07, 0.1, 0.5); break;
      case 'stir': this.noiseHit(o, t, 0.3, 0.12, 'bandpass', 500 * p, 3, 1100); this.bubbles(o, t + 0.05, 2, 0.04, 350); break;
      case 'pour': for (let i = 0; i < 4; i++) this.sweep(o, 'sine', (420 - i * 40) * p, 180, t + i * 0.07, 0.06, 0.12); this.noiseHit(o, t, 0.35, 0.05, 'bandpass', 1200, 1); break;
      case 'wash': this.noiseHit(o, t, 0.28, 0.16, 'bandpass', 1300 * p, 1.2, 2400); this.bubbles(o, t + 0.04, 4, 0.035, 700, 0.2); break;
      case 'washdone': this.bell(o, 2600 * p, t, 0.06, 0.6); this.bell(o, 3300 * p, t + 0.08, 0.05, 0.5); break;
      case 'toss': case 'throw': case 'dash':
        this.noiseHit(o, t, name === 'dash' ? 0.18 : 0.26, name === 'dash' ? 0.14 : 0.18, 'bandpass', 500, 1.4, 2400);
        if (name === 'throw') this.sweep(o, 'sine', 400 * p, 900, t, 0.15, 0.05);
        break;
      case 'trash': for (let i = 0; i < 4; i++) this.noiseHit(o, t + i * 0.04 + Math.random() * 0.02, 0.05, 0.12, 'bandpass', 800 + Math.random() * 1500, 2); this.sweep(o, 'sine', 140, 60, t + 0.12, 0.15, 0.25); break;
      // ---- service
      case 'order': // ticket printer chatter, then a little bell
        for (let i = 0; i < 6; i++) this.noiseHit(o, t + i * 0.028, 0.02, 0.06, 'bandpass', 3200, 3);
        this.bell(o, 1760 * p, t + 0.2, 0.08, 0.9);
        break;
      case 'take': this.noiseHit(o, t, 0.08, 0.06, 'bandpass', 4200, 1, 2000); notes([79, 86], 0.06, 0.08, 0.4); break;
      case 'ready': this.bell(o, 2093 * p, t, 0.1, 1.2); break; // kitchen timer ding
      case 'warn': this.bell(o, 2637, t, 0.07, 0.25); this.bell(o, 2637, t + 0.12, 0.07, 0.25); this.bell(o, 2637, t + 0.24, 0.07, 0.4); break;
      case 'serve': // service bell + happy arpeggio
        this.bell(o, 1568 * p, t, 0.14, 1.6);
        notes([72, 76, 79, 84], 0.06, 0.07, 0.7);
        break;
      case 'coin': this.bell(o, 1975 * p, t, 0.07, 0.25, [1, 2.0, 3.0]); this.bell(o, 2637 * p, t + 0.07, 0.08, 0.6, [1, 2.0, 3.0]); break;
      case 'buy': this.noiseHit(o, t, 0.06, 0.15, 'lowpass', 600); this.bell(o, 2349, t + 0.05, 0.12, 1.2); this.sfx('coin'); break;
      case 'wrong': this.bone(o, 233 * p, t, 0.22, 0.09); this.bone(o, 220 * p, t + 0.24, 0.35, 0.09, 0.9); break;
      case 'expire': this.bone(o, 196, t, 0.2, 0.08); this.bone(o, 185, t + 0.22, 0.2, 0.08); this.bone(o, 175, t + 0.44, 0.55, 0.08, 0.88); break;
      case 'reject': this.sweep(o, 'square', 190, 150, t, 0.12, 0.05, 900); break;
      // ---- fire
      case 'burn': this.noiseHit(o, t, 0.7, 0.25, 'lowpass', 300, 1, 1400); this.sweep(o, 'sawtooth', 110, 55, t, 0.5, 0.05, 400); break;
      case 'fire': this.noiseHit(o, t, 0.8, 0.35, 'lowpass', 200, 0.8, 2200); this.sweep(o, 'sine', 70, 140, t, 0.35, 0.3); break;
      case 'extinguish': this.noiseHit(o, t, 0.6, 0.28, 'highpass', 1500, 0.5, 4000); this.noiseHit(o, t + 0.1, 0.5, 0.08, 'bandpass', 600, 1); break;
      // ---- chef
      case 'bump': { // cartoon boing
        const os = this.osc('sine', 160 * p, t, 0.45); os.frequency.exponentialRampToValueAtTime(420 * p, t + 0.06);
        const lfo = this.osc('sine', 16, t, 0.45); const lg = this.ctx.createGain(); lg.gain.setValueAtTime(90, t); lg.gain.exponentialRampToValueAtTime(1, t + 0.4); lfo.connect(lg); lg.connect(os.frequency);
        const g = this.env(t, 0.004, 0.25, 0.35); os.connect(g); g.connect(o);
        break;
      }
      case 'emote': this.sweep(o, 'sine', 500 * p, 800, t, 0.1, 0.12); this.sweep(o, 'sine', 800 * p, 650, t + 0.1, 0.14, 0.1); break;
      case 'respawn': for (let i = 0; i < 6; i++) this.bell(o, midi(72 + i * 2) * p, t + i * 0.04, 0.04, 0.4, [1, 3.01]); break;
      // ---- round flow
      case 'countdown': this.bell(o, 1046, t, 0.09, 0.3, [1, 2.0]); this.clave(o, t, 0.08); break;
      case 'go': this.bell(o, 2093, t, 0.12, 0.9, [1, 2.0, 3.0]); this.accordion(o, midi(60), t, 0.5, 0.03); this.accordion(o, midi(64), t, 0.5, 0.025); this.accordion(o, midi(67), t, 0.5, 0.025); break;
      case 'whistle': { // referee whistle with the pea rattle
        const os = this.osc('sine', 2900, t, 0.65); const lfo = this.osc('square', 38, t, 0.65); const lg = this.ctx.createGain(); lg.gain.value = 140; lfo.connect(lg); lg.connect(os.frequency);
        const g = this.env(t, 0.01, 0.08, 0.2, 0.9, 0.5); os.connect(g); g.connect(o);
        break;
      }
      case 'star': notes([84, 88, 91, 96], 0.07, 0.1, 0.9); break;
      case 'levelup': [60, 64, 67, 72].forEach((n, i) => this.accordion(o, midi(n), t + i * 0.08, 0.5 - i * 0.05, 0.03)); notes([84, 88, 91, 96], 0.08, 0.06, 0.9); break;
      case 'chaos': { const os = this.osc('sawtooth', 500, t, 0.9); for (let i = 0; i < 4; i++) { os.frequency.linearRampToValueAtTime(800, t + i * 0.2 + 0.1); os.frequency.linearRampToValueAtTime(500, t + i * 0.2 + 0.2); } const f = this.lp(1800); const g = this.env(t, 0.02, 0.04, 0.2, 0.9, 0.75); os.connect(f); f.connect(g); g.connect(o); break; }
      // ---- social
      case 'join': notes([67, 72, 76], 0.07, 0.08, 0.5); break;
      case 'leave': notes([76, 72, 67], 0.07, 0.07, 0.5); break;
      case 'chat': this.sweep(o, 'sine', 900, 1400, t, 0.05, 0.08); this.noiseHit(o, t, 0.01, 0.04, 'bandpass', 3000, 2); break;
    }
  }

  // ================================================================ ambient loops
  /** baked noise textures: sizzle with fat crackles, a rumbling fire, bubbling water, spray hiss */
  private loopBuf(name: 'sizzle' | 'fire' | 'spray' | 'boil') {
    const have = this.loopBufs[name]; if (have) return have;
    const ctx = this.ctx!, sr = ctx.sampleRate, n = sr * 3;
    const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    let lp = 0, hp = 0, prev = 0, am = 0.5;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (i % 256 === 0) am += (Math.random() - 0.5) * 0.25, am = Math.max(0.25, Math.min(1, am));
      if (name === 'sizzle' || name === 'spray') { hp = 0.92 * (hp + w - prev); prev = w; d[i] = hp * (name === 'sizzle' ? am : 0.8); }
      else if (name === 'fire') { lp += (w - lp) * 0.06; d[i] = lp * 3 * am; }
      else d[i] = 0;
    }
    if (name === 'sizzle' || name === 'fire') { // crackles / pops
      const pops = name === 'sizzle' ? 220 : 90;
      for (let k = 0; k < pops; k++) {
        const at = Math.floor(Math.random() * (n - 800)), a = (name === 'fire' ? 1.2 : 0.8) * (0.3 + Math.random()), len = 60 + Math.floor(Math.random() * 300);
        for (let j = 0; j < len; j++) d[at + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / (len / 5));
      }
    }
    if (name === 'boil') {
      for (let k = 0; k < 160; k++) {
        const at = Math.floor(Math.random() * (n - sr * 0.05)), f0 = 250 + Math.random() * 500, len = Math.floor(sr * (0.02 + Math.random() * 0.03));
        let ph = 0;
        for (let j = 0; j < len; j++) { const k2 = j / len; ph += (2 * Math.PI * f0 * (1 + k2 * 1.5)) / sr; d[at + j] += Math.sin(ph) * Math.sin(Math.PI * k2) * 0.5; }
      }
      for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.03; d[i] += lp * 0.6; }
    }
    // fade the loop seam
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[n - fade + i] * (1 - k); }
    this.loopBufs[name] = b; return b;
  }

  /** looping ambient sounds with intensity 0..1 (sizzle, fire, extinguisher spray, boiling pot) */
  loop(name: 'sizzle' | 'fire' | 'spray' | 'boil', level: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    let l = this.loops.get(name);
    if (!l && level > 0.01) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource(); src.buffer = this.loopBuf(name); src.loop = true; src.loopEnd = 3 - 0.05;
      const filter = ctx.createBiquadFilter();
      if (name === 'spray') { filter.type = 'bandpass'; filter.frequency.value = 3000; filter.Q.value = 0.4; }
      else { filter.type = 'lowpass'; filter.frequency.value = name === 'fire' ? 1800 : 12000; }
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter); filter.connect(gain); gain.connect(this.sfxBus);
      src.start(0, Math.random() * 2);
      l = { src, gain };
      this.loops.set(name, l);
    }
    if (!l) return;
    const max = name === 'sizzle' ? 0.1 : name === 'fire' ? 0.3 : name === 'boil' ? 0.08 : 0.16;
    l.gain.gain.setTargetAtTime(Math.min(1, level) * max, this.ctx.currentTime, 0.12);
  }
  stopLoops() { for (const name of this.loops.keys()) this.loop(name as any, 0); }
}

export const audio = new AudioEngine();
export type { TrackName };
