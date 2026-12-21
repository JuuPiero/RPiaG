// Procedural music and sound effects (Web Audio): every tune is written here as chords + a seeded melody,
// played by a small look-ahead sequencer with a few synthesized instruments. No audio files.
import type { Surface } from './World';

type Inst = 'pluck' | 'flute' | 'pad' | 'bass' | 'bell' | 'brass' | 'kick' | 'snare' | 'hat';

interface Track {
  bpm: number;
  /** root midi note of each bar's chord + chord type */
  bars: [number, 'maj' | 'min' | 'maj7' | 'min7' | 'sus' | 'dim'][];
  scale: number[];
  tonic: number;
  lead: Inst;
  arp?: Inst;
  pad?: boolean;
  drums?: 'soft' | 'march' | 'battle' | 'none';
  seed: number;
  loop: boolean;
  density: number;
  bassStyle?: 'root' | 'walk' | 'drive';
}

const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10], HAR = [0, 2, 3, 5, 7, 8, 11];
const CHORDS = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], sus: [0, 5, 7], dim: [0, 3, 6] };

const TRACKS: Record<string, Track> = {
  title: { bpm: 72, tonic: 62, scale: MAJ, bars: [[62, 'maj7'], [59, 'min7'], [55, 'maj7'], [57, 'sus'], [62, 'maj7'], [66, 'min7'], [55, 'maj7'], [57, 'maj']], lead: 'bell', arp: 'pluck', pad: true, drums: 'none', seed: 3, loop: true, density: 0.45 },
  village: { bpm: 96, tonic: 67, scale: MAJ, bars: [[67, 'maj'], [62, 'maj'], [64, 'min'], [60, 'maj'], [67, 'maj'], [62, 'maj'], [60, 'maj'], [62, 'sus']], lead: 'flute', arp: 'pluck', pad: true, drums: 'soft', seed: 11, loop: true, density: 0.6, bassStyle: 'walk' },
  field: { bpm: 116, tonic: 62, scale: MAJ, bars: [[62, 'maj'], [67, 'maj'], [59, 'min'], [57, 'maj'], [62, 'maj'], [67, 'maj'], [64, 'min'], [57, 'sus']], lead: 'flute', arp: 'pluck', pad: true, drums: 'march', seed: 23, loop: true, density: 0.7, bassStyle: 'drive' },
  forest: { bpm: 84, tonic: 64, scale: MIN, bars: [[64, 'min'], [60, 'maj7'], [62, 'maj'], [59, 'min'], [64, 'min'], [57, 'min7'], [60, 'maj7'], [59, 'sus']], lead: 'bell', arp: 'pluck', pad: true, drums: 'soft', seed: 37, loop: true, density: 0.5, bassStyle: 'root' },
  ruins: { bpm: 70, tonic: 62, scale: DOR, bars: [[62, 'min'], [62, 'sus'], [60, 'maj'], [62, 'min'], [58, 'maj'], [60, 'maj'], [57, 'min'], [57, 'sus']], lead: 'flute', arp: 'bell', pad: true, drums: 'none', seed: 41, loop: true, density: 0.35, bassStyle: 'root' },
  battle: { bpm: 152, tonic: 57, scale: MIN, bars: [[57, 'min'], [53, 'maj'], [55, 'maj'], [57, 'min'], [57, 'min'], [53, 'maj'], [52, 'maj'], [52, 'sus']], lead: 'brass', arp: 'pluck', pad: false, drums: 'battle', seed: 53, loop: true, density: 0.8, bassStyle: 'drive' },
  boss: { bpm: 164, tonic: 50, scale: MIN, bars: [[50, 'min'], [46, 'maj'], [48, 'maj'], [49, 'dim'], [50, 'min'], [53, 'maj'], [55, 'min'], [49, 'dim']], lead: 'brass', arp: 'pluck', pad: true, drums: 'battle', seed: 67, loop: true, density: 0.85, bassStyle: 'drive' },
  victory: { bpm: 132, tonic: 67, scale: MAJ, bars: [[67, 'maj'], [72, 'maj'], [74, 'maj'], [67, 'maj']], lead: 'brass', arp: 'pluck', pad: true, drums: 'march', seed: 71, loop: false, density: 0.9, bassStyle: 'root' },
  // one theme per land (phase 5): the hills, the deep ruins, the harbour, the coast, the snow, the summit, the crypts
  hills: { bpm: 108, tonic: 64, scale: MAJ, bars: [[64, 'maj'], [59, 'maj'], [61, 'min'], [57, 'maj'], [64, 'maj'], [66, 'min'], [57, 'maj'], [59, 'sus']], lead: 'flute', arp: 'pluck', pad: true, drums: 'soft', seed: 29, loop: true, density: 0.65, bassStyle: 'walk' },
  emberhold: { bpm: 76, tonic: 57, scale: HAR, bars: [[57, 'min'], [53, 'maj'], [50, 'min'], [52, 'maj'], [57, 'min'], [55, 'maj'], [53, 'maj7'], [52, 'sus']], lead: 'brass', arp: 'bell', pad: true, drums: 'none', seed: 43, loop: true, density: 0.4, bassStyle: 'root' },
  harbour: { bpm: 112, tonic: 62, scale: MIX, bars: [[62, 'maj'], [60, 'maj'], [62, 'maj'], [57, 'maj'], [62, 'maj'], [60, 'maj'], [55, 'maj'], [57, 'sus']], lead: 'flute', arp: 'pluck', pad: false, drums: 'march', seed: 97, loop: true, density: 0.75, bassStyle: 'walk' },
  coast: { bpm: 92, tonic: 69, scale: MAJ, bars: [[69, 'maj7'], [64, 'maj'], [66, 'min7'], [62, 'maj7'], [69, 'maj7'], [71, 'min7'], [62, 'maj7'], [64, 'sus']], lead: 'flute', arp: 'bell', pad: true, drums: 'soft', seed: 101, loop: true, density: 0.5, bassStyle: 'root' },
  frost: { bpm: 64, tonic: 64, scale: MIN, bars: [[64, 'min'], [60, 'maj7'], [67, 'maj'], [62, 'maj'], [64, 'min'], [57, 'min7'], [60, 'maj7'], [59, 'sus']], lead: 'bell', arp: 'bell', pad: true, drums: 'none', seed: 113, loop: true, density: 0.35, bassStyle: 'root' },
  summit: { bpm: 96, tonic: 62, scale: MIN, bars: [[62, 'min'], [58, 'maj'], [60, 'maj'], [57, 'min'], [62, 'min'], [65, 'maj'], [60, 'maj'], [57, 'sus']], lead: 'brass', arp: 'pluck', pad: true, drums: 'march', seed: 127, loop: true, density: 0.7, bassStyle: 'drive' },
  crypt: { bpm: 60, tonic: 62, scale: DOR, bars: [[62, 'min'], [62, 'min7'], [58, 'maj7'], [60, 'sus'], [62, 'min'], [55, 'min'], [57, 'dim'], [57, 'sus']], lead: 'bell', arp: 'pluck', pad: true, drums: 'none', seed: 131, loop: true, density: 0.3, bassStyle: 'root' },
  deep: { bpm: 56, tonic: 55, scale: HAR, bars: [[55, 'min'], [51, 'maj'], [54, 'dim'], [55, 'min'], [48, 'maj7'], [50, 'sus'], [54, 'dim'], [50, 'maj']], lead: 'flute', arp: 'bell', pad: true, drums: 'soft', seed: 139, loop: true, density: 0.35, bassStyle: 'root' },
  // the boss's second phase (Battle.ts: below half HP)
  boss2: { bpm: 176, tonic: 52, scale: HAR, bars: [[52, 'min'], [48, 'maj'], [50, 'maj'], [51, 'dim'], [52, 'min'], [55, 'maj'], [57, 'min'], [51, 'dim']], lead: 'brass', arp: 'pluck', pad: true, drums: 'battle', seed: 149, loop: true, density: 0.9, bassStyle: 'drive' },
  ending: { bpm: 80, tonic: 67, scale: MAJ, bars: [[67, 'maj7'], [64, 'min7'], [60, 'maj7'], [62, 'sus'], [67, 'maj7'], [71, 'min7'], [60, 'maj7'], [62, 'maj']], lead: 'flute', arp: 'bell', pad: true, drums: 'soft', seed: 83, loop: true, density: 0.55, bassStyle: 'walk' },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rng = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};

interface Note { t: number; inst: Inst; midi: number; dur: number; vel: number }

/** Writes one loop of a track as notes (beats). */
function compose(tr: Track): { notes: Note[]; beats: number } {
  const R = rng(tr.seed);
  const notes: Note[] = [];
  const bars = tr.bars.length;
  let prev = tr.tonic + 12;
  // a motif of 2 bars repeated with variations: memorable loops
  const motif: [number, number][] = [];
  {
    let t = 0;
    while (t < 8) {
      const d = R() < 0.55 ? 1 : R() < 0.5 ? 0.5 : 2;
      motif.push([t, d]);
      t += d;
    }
  }
  for (let b = 0; b < bars; b++) {
    const [root, kind] = tr.bars[b];
    const chord = CHORDS[kind].map((i) => root + i);
    const t0 = b * 4;
    // pad
    if (tr.pad) for (const n of chord) notes.push({ t: t0, inst: 'pad', midi: n - 12, dur: 4, vel: 0.22 });
    // bass
    const bassRoot = root - 24 + (root - 24 < 33 ? 12 : 0);
    if (tr.bassStyle === 'drive') for (let k = 0; k < 8; k++) notes.push({ t: t0 + k * 0.5, inst: 'bass', midi: bassRoot + (k === 6 ? 7 : 0), dur: 0.45, vel: 0.5 });
    else if (tr.bassStyle === 'walk') for (let k = 0; k < 4; k++) notes.push({ t: t0 + k, inst: 'bass', midi: bassRoot + [0, 7, 12, 7][k], dur: 0.9, vel: 0.45 });
    else notes.push({ t: t0, inst: 'bass', midi: bassRoot, dur: 3.8, vel: 0.5 });
    // arpeggio
    if (tr.arp) {
      const step = tr.bpm > 120 ? 0.5 : 0.5;
      for (let k = 0; k < 4 / step; k++) {
        const n = chord[[0, 1, 2, 1, 0, 2, 1, 2][k % 8] % chord.length] + 12;
        notes.push({ t: t0 + k * step, inst: tr.arp, midi: n, dur: step * 0.9, vel: 0.16 + (k % 4 === 0 ? 0.06 : 0) });
      }
    }
    // melody: the motif's rhythm, pitches walking over the scale and landing on chord tones
    const half = b % 2;
    for (const [mt, md] of motif) {
      if (mt < half * 4 || mt >= half * 4 + 4) continue;
      if (R() > tr.density + 0.2) continue;
      const strong = Number.isInteger(mt);
      let cand: number;
      if (strong) {
        const tones = chord.flatMap((n) => [n + 12, n + 24]).filter((n) => n >= tr.tonic && n <= tr.tonic + 19);
        cand = tones.reduce((a, n) => (Math.abs(n - prev) < Math.abs(a - prev) ? n : a), tones[0] ?? prev);
        if (R() < 0.3) cand = tones[Math.floor(R() * tones.length)] ?? cand;
      } else {
        const deg = Math.floor(R() * 3) - 1;
        cand = prev + deg * (tr.scale.includes(((prev - tr.tonic + 1 + 120) % 12)) ? 1 : 2);
        // snap into the scale
        for (let k = 0; k < 3 && !tr.scale.includes((cand - tr.tonic + 120) % 12); k++) cand++;
      }
      prev = cand;
      notes.push({ t: t0 + mt - half * 4, inst: tr.lead, midi: cand, dur: md * 0.92, vel: 0.32 });
    }
    // drums
    if (tr.drums === 'soft') for (let k = 0; k < 4; k++) notes.push({ t: t0 + k, inst: k % 2 ? 'hat' : 'kick', midi: 0, dur: 0.1, vel: k % 2 ? 0.08 : 0.25 });
    if (tr.drums === 'march') for (let k = 0; k < 8; k++) notes.push({ t: t0 + k * 0.5, inst: k % 4 === 0 ? 'kick' : k % 4 === 2 ? 'snare' : 'hat', midi: 0, dur: 0.1, vel: k % 4 === 2 ? 0.18 : 0.12 });
    if (tr.drums === 'battle')
      for (let k = 0; k < 8; k++) {
        notes.push({ t: t0 + k * 0.5, inst: 'hat', midi: 0, dur: 0.05, vel: 0.07 });
        if (k % 2 === 0) notes.push({ t: t0 + k * 0.5, inst: k % 4 === 2 ? 'snare' : 'kick', midi: 0, dur: 0.1, vel: 0.3 });
        if (k === 7) notes.push({ t: t0 + 3.75, inst: 'kick', midi: 0, dur: 0.1, vel: 0.22 });
      }
  }
  return { notes, beats: bars * 4 };
}

export class Sfx {
  static ctx: AudioContext | null = null;
  private static master: GainNode | null = null;
  private static musicBus: GainNode | null = null;
  private static sfxBus: GainNode | null = null;
  private static noise: AudioBuffer | null = null;
  private static current = '';
  private static song: { notes: Note[]; beats: number; bpm: number; loop: boolean } | null = null;
  private static songStart = 0;
  private static scheduledUntil = 0;
  private static nextIndex = 0;
  private static loopIndex = 0;
  private static musicVol = 0.55;
  private static sfxVol = 0.7;
  private static songGain: GainNode | null = null;

  static unlock() {
    if (typeof AudioContext === 'undefined') return;
    if (!Sfx.ctx) {
      const ctx = new AudioContext();
      Sfx.ctx = ctx;
      Sfx.master = ctx.createGain();
      Sfx.master.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      Sfx.master.connect(comp).connect(ctx.destination);
      Sfx.musicBus = ctx.createGain();
      Sfx.sfxBus = ctx.createGain();
      Sfx.musicBus.gain.value = Sfx.musicVol;
      Sfx.sfxBus.gain.value = Sfx.sfxVol;
      // a cheap room: feedback delay on the music
      const delay = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter();
      delay.delayTime.value = 0.31;
      fb.gain.value = 0.32;
      wet.gain.value = 0.28;
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      Sfx.musicBus.connect(Sfx.master);
      Sfx.musicBus.connect(delay);
      delay.connect(lp).connect(fb).connect(delay);
      lp.connect(wet).connect(Sfx.master);
      Sfx.sfxBus.connect(Sfx.master);
      const len = ctx.sampleRate;
      Sfx.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = Sfx.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (Sfx.current) {
        const c = Sfx.current;
        Sfx.current = '';
        Sfx.music(c);
      }
    }
    if (Sfx.ctx.state === 'suspended') void Sfx.ctx.resume();
  }

  static setVolumes(music: number, sfx: number) {
    Sfx.musicVol = music;
    Sfx.sfxVol = sfx;
    if (Sfx.musicBus) Sfx.musicBus.gain.value = music;
    if (Sfx.sfxBus) Sfx.sfxBus.gain.value = sfx;
  }

  /** Switches the music (cross-fade); '' = silence. */
  static music(name: string) {
    if (name === Sfx.current) return;
    Sfx.current = name;
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.musicBus) return;
    if (Sfx.songGain) {
      const g = Sfx.songGain;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => g.disconnect(), 2000);
    }
    Sfx.songGain = null;
    Sfx.song = null;
    const tr = TRACKS[name];
    if (!tr) return;
    const { notes, beats } = compose(tr);
    notes.sort((a, b) => a.t - b.t);
    Sfx.song = { notes, beats, bpm: tr.bpm, loop: tr.loop };
    Sfx.songGain = ctx.createGain();
    Sfx.songGain.gain.value = 0;
    Sfx.songGain.gain.setTargetAtTime(1, ctx.currentTime + 0.1, 0.3);
    Sfx.songGain.connect(Sfx.musicBus);
    Sfx.songStart = ctx.currentTime + 0.15;
    Sfx.scheduledUntil = Sfx.songStart;
    Sfx.nextIndex = 0;
    Sfx.loopIndex = 0;
  }

  /** Schedules the next notes (call every frame). */
  static update() {
    const ctx = Sfx.ctx, song = Sfx.song;
    if (!ctx || !song || !Sfx.songGain || ctx.state !== 'running') return;
    const spb = 60 / song.bpm;
    const horizon = ctx.currentTime + 0.4;
    for (let guard = 0; guard < 256; guard++) {
      if (Sfx.nextIndex >= song.notes.length) {
        if (!song.loop) return;
        Sfx.nextIndex = 0;
        Sfx.loopIndex++;
      }
      const n = song.notes[Sfx.nextIndex];
      const at = Sfx.songStart + (Sfx.loopIndex * song.beats + n.t) * spb;
      if (at > horizon) return;
      if (at >= ctx.currentTime - 0.05) Sfx.voice(n.inst, n.midi, at, n.dur * spb, n.vel, Sfx.songGain);
      Sfx.nextIndex++;
    }
  }

  private static voice(inst: Inst, midi: number, at: number, dur: number, vel: number, out: AudioNode) {
    const ctx = Sfx.ctx!;
    const g = ctx.createGain();
    g.connect(out);
    const f = mtof(midi);
    const env = (a: number, d: number, s: number, r: number) => {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vel, at + a);
      g.gain.setTargetAtTime(vel * s, at + a, d);
      g.gain.setTargetAtTime(0, at + Math.max(dur, a), r);
    };
    const osc = (type: OscillatorType, freq: number, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      o.start(at);
      o.stop(at + dur + 1.5);
      return o;
    };
    switch (inst) {
      case 'pluck': {
        const o = osc('triangle', f);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3500, at);
        lp.frequency.exponentialRampToValueAtTime(600, at + 0.3);
        o.connect(lp).connect(g);
        env(0.005, 0.12, 0.25, 0.12);
        break;
      }
      case 'flute': {
        const o = osc('sine', f), o2 = osc('triangle', f * 2);
        const vib = ctx.createOscillator(), vg = ctx.createGain();
        vib.frequency.value = 5.2;
        vg.gain.value = f * 0.006;
        vib.connect(vg).connect(o.frequency);
        vib.start(at + 0.15);
        vib.stop(at + dur + 1);
        const g2 = ctx.createGain();
        g2.gain.value = 0.15;
        o.connect(g);
        o2.connect(g2).connect(g);
        env(0.05, 0.2, 0.75, 0.12);
        break;
      }
      case 'bell': {
        const o = osc('sine', f), o2 = osc('sine', f * 2.76), o3 = osc('sine', f * 5.4);
        const g2 = ctx.createGain(), g3 = ctx.createGain();
        g2.gain.value = 0.3;
        g3.gain.value = 0.12;
        o.connect(g);
        o2.connect(g2).connect(g);
        o3.connect(g3).connect(g);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(vel, at + 0.004);
        g.gain.setTargetAtTime(0, at + 0.004, 0.45);
        break;
      }
      case 'pad': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        for (const d of [-8, 8]) osc('sawtooth', f, d).connect(lp);
        lp.connect(g);
        env(0.6, 0.8, 0.8, 0.5);
        break;
      }
      case 'bass': {
        const o = osc('triangle', f), o2 = osc('sine', f / 2);
        o.connect(g);
        o2.connect(g);
        env(0.01, 0.2, 0.6, 0.06);
        break;
      }
      case 'brass': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(600, at);
        lp.frequency.linearRampToValueAtTime(2600, at + 0.08);
        lp.frequency.setTargetAtTime(1400, at + 0.1, 0.2);
        osc('sawtooth', f, -5).connect(lp);
        osc('square', f, 5).connect(lp);
        lp.connect(g);
        vel *= 0.6;
        env(0.03, 0.2, 0.55, 0.08);
        break;
      }
      case 'kick': {
        const o = osc('sine', 120);
        o.frequency.setValueAtTime(140, at);
        o.frequency.exponentialRampToValueAtTime(40, at + 0.15);
        o.connect(g);
        g.gain.setValueAtTime(vel, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
        break;
      }
      case 'snare':
      case 'hat': {
        const s = ctx.createBufferSource();
        s.buffer = Sfx.noise;
        const hp = ctx.createBiquadFilter();
        hp.type = inst === 'hat' ? 'highpass' : 'bandpass';
        hp.frequency.value = inst === 'hat' ? 7000 : 1800;
        s.connect(hp).connect(g);
        g.gain.setValueAtTime(vel, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + (inst === 'hat' ? 0.05 : 0.16));
        s.start(at);
        s.stop(at + 0.3);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- weather / nature ambience
  private static amb: { rain: GainNode; wind: GainNode; windFilter: BiquadFilterNode } | null = null;
  private static nextCritter = 0;

  /** Rain and wind loops (filtered noise) cross-faded to `rain` / `wind` (0-1); birds by day, crickets / owls by night. */
  static ambience(rain: number, wind: number, night: boolean, quiet = false) {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.noise || !Sfx.sfxBus || ctx.state !== 'running') return;
    if (!Sfx.amb) {
      const loop = (type: BiquadFilterType, freq: number, q: number) => {
        const s = ctx.createBufferSource();
        s.buffer = Sfx.noise;
        s.loop = true;
        s.playbackRate.value = 0.5 + Math.random() * 0.1;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        s.connect(f).connect(g).connect(Sfx.sfxBus!);
        s.start();
        return { g, f };
      };
      const r = loop('highpass', 900, 0.4);
      const w = loop('bandpass', 380, 0.8);
      Sfx.amb = { rain: r.g, wind: w.g, windFilter: w.f };
    }
    const t = ctx.currentTime;
    const k = quiet ? 0.35 : 1;
    Sfx.amb.rain.gain.setTargetAtTime(0.32 * rain * k, t, 0.8);
    Sfx.amb.wind.gain.setTargetAtTime((0.05 + 0.22 * wind) * wind * k, t, 1.2);
    // gusts: the wind's band wanders
    Sfx.amb.windFilter.frequency.setTargetAtTime(300 + 260 * Math.sin(t * 0.37) + 180 * wind, t, 0.5);
    if (quiet || rain > 0.3 || t < Sfx.nextCritter) return;
    Sfx.nextCritter = t + (night ? 0.9 + Math.random() * 1.6 : 2.5 + Math.random() * 5);
    const g = ctx.createGain();
    g.connect(Sfx.sfxBus);
    if (night && Math.random() < 0.12) {
      // an owl: two soft low hoots
      for (const [d, f] of [[0, 410], [0.42, 380]] as const) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t + d);
        o.frequency.linearRampToValueAtTime(f * 0.92, t + d + 0.32);
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, t + d);
        e.gain.linearRampToValueAtTime(0.06, t + d + 0.06);
        e.gain.linearRampToValueAtTime(0, t + d + 0.34);
        o.connect(e).connect(g);
        o.start(t + d);
        o.stop(t + d + 0.4);
      }
    } else if (night) {
      // crickets: a few fast chirps
      const n = 3 + Math.floor(Math.random() * 3);
      const f = 4200 + Math.random() * 600;
      for (let i = 0; i < n; i++) {
        const at = t + i * 0.07;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, at);
        e.gain.linearRampToValueAtTime(0.018, at + 0.012);
        e.gain.linearRampToValueAtTime(0, at + 0.045);
        o.connect(e).connect(g);
        o.start(at);
        o.stop(at + 0.06);
      }
    } else {
      // a songbird: a short warble of rising / falling sweeps
      const n = 2 + Math.floor(Math.random() * 4);
      const base = 2400 + Math.random() * 1400;
      for (let i = 0; i < n; i++) {
        const at = t + i * (0.09 + Math.random() * 0.05);
        const o = ctx.createOscillator();
        o.type = 'sine';
        const up = Math.random() < 0.5;
        o.frequency.setValueAtTime(base * (up ? 0.8 : 1.2), at);
        o.frequency.exponentialRampToValueAtTime(base * (up ? 1.25 : 0.85), at + 0.07);
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, at);
        e.gain.linearRampToValueAtTime(0.035, at + 0.01);
        e.gain.linearRampToValueAtTime(0, at + 0.08);
        o.connect(e).connect(g);
        o.start(at);
        o.stop(at + 0.1);
      }
    }
    setTimeout(() => g.disconnect(), 3000);
  }

  /** Thunder: a crack then a long low rumble (`distance` 0 = overhead, 1 = far). */
  static thunder(distance = 0.5) {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.noise || !Sfx.sfxBus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.15 + distance * 1.4;
    const s = ctx.createBufferSource();
    s.buffer = Sfx.noise;
    s.playbackRate.value = 0.25;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800 - distance * 1200, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 2.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9 - distance * 0.45, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);
    s.connect(lp).connect(g).connect(Sfx.sfxBus);
    s.start(t);
    s.stop(t + 3.8);
  }

  /** Sound effects. */
  /**
   * A footstep on a surface (World.surfaceAt): filtered noise bursts + a little thud, each step a bit different.
   * `wet` adds a soft splash (rain-soaked grass / paths); `run` steps are a little louder and shorter.
   */
  static footstep(surface: Surface, wet = false, run = false) {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.sfxBus || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.005, out = Sfx.sfxBus;
    const k = 0.85 + Math.random() * 0.3, loud = run ? 1.25 : 1;
    const burst = (at: number, dur: number, freq: number, vel: number, type: BiquadFilterType, q = 1, sweepTo = 0) => {
      const s = ctx.createBufferSource();
      s.buffer = Sfx.noise;
      s.playbackRate.value = k;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(freq * k, t0 + at);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo * k, t0 + at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.linearRampToValueAtTime(vel * loud, t0 + at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + at + dur);
      s.connect(f).connect(g).connect(out);
      s.start(t0 + at, Math.random() * 0.5);
      s.stop(t0 + at + dur + 0.05);
    };
    const thud = (freq: number, dur: number, vel: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(freq * k, t0);
      o.frequency.exponentialRampToValueAtTime(freq * 0.55 * k, t0 + dur);
      g.gain.setValueAtTime(vel * loud, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g).connect(out);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    };
    switch (surface) {
      case 'grass': burst(0, 0.07, 1400, 0.07, 'bandpass', 0.7); burst(0.02, 0.09, 4200, 0.03, 'highpass'); thud(90, 0.05, 0.05); break;
      case 'dirt': burst(0, 0.06, 700, 0.1, 'bandpass', 0.9); thud(110, 0.05, 0.07); break;
      case 'sand': burst(0, 0.11, 2200, 0.06, 'lowpass', 0.7, 800); break;
      case 'stone': burst(0, 0.03, 2600, 0.09, 'bandpass', 2); thud(160, 0.04, 0.08); break;
      case 'wood': thud(210, 0.09, 0.14); burst(0, 0.05, 900, 0.06, 'bandpass', 3); break;
      case 'snow': for (let i = 0; i < 4; i++) burst(i * 0.018, 0.04, 2800 + i * 400, 0.05, 'bandpass', 1.5); thud(80, 0.06, 0.04); break;
      case 'ice': burst(0, 0.03, 5200, 0.06, 'highpass'); thud(240, 0.04, 0.06); break;
      case 'water': burst(0, 0.16, 900, 0.12, 'bandpass', 0.8, 2600); burst(0.05, 0.12, 3000, 0.05, 'highpass'); break;
    }
    if (wet && surface !== 'water' && surface !== 'wood') burst(0.01, 0.08, 1800, 0.04, 'bandpass', 1, 3200);
  }

  static play(name: 'cursor' | 'confirm' | 'cancel' | 'hit' | 'crit' | 'break' | 'heal' | 'magic' | 'chest' | 'levelup' | 'save' | 'coin' | 'miss' | 'buzz' | 'encounter' | 'step' | 'boost' | 'ko' | 'fire' | 'ice' | 'wind' | 'light' | 'door') {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.sfxBus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01, out = Sfx.sfxBus;
    const v = (inst: Inst, midi: number, dt: number, dur: number, vel: number) => Sfx.voice(inst, midi, t + dt, dur, vel, out);
    const noise = (dur: number, freq: number, vel: number, type: BiquadFilterType = 'bandpass', sweepTo = 0) => {
      const s = ctx.createBufferSource();
      s.buffer = Sfx.noise;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f).connect(g).connect(out);
      s.start(t);
      s.stop(t + dur + 0.05);
    };
    switch (name) {
      case 'cursor': v('pluck', 88, 0, 0.04, 0.25); break;
      case 'confirm': v('pluck', 84, 0, 0.06, 0.3); v('pluck', 91, 0.05, 0.08, 0.3); break;
      case 'cancel': v('pluck', 79, 0, 0.06, 0.3); v('pluck', 72, 0.05, 0.08, 0.3); break;
      case 'buzz': v('brass', 40, 0, 0.15, 0.5); break;
      case 'hit': noise(0.12, 900, 0.7, 'bandpass', 300); v('kick', 0, 0, 0.1, 0.5); break;
      case 'crit': noise(0.2, 1600, 0.8, 'bandpass', 200); v('kick', 0, 0, 0.1, 0.8); v('brass', 52, 0, 0.12, 0.5); break;
      case 'break': for (let k = 0; k < 4; k++) v('bell', 84 + k * 5, k * 0.04, 0.2, 0.35); noise(0.35, 3000, 0.6, 'highpass'); v('kick', 0, 0, 0.1, 0.9); break;
      case 'heal': for (let k = 0; k < 5; k++) v('bell', 79 + [0, 4, 7, 12, 16][k], k * 0.06, 0.3, 0.25); break;
      case 'magic': noise(0.5, 300, 0.4, 'bandpass', 4000); v('bell', 76, 0.1, 0.3, 0.2); break;
      case 'fire': noise(0.5, 2000, 0.6, 'lowpass', 200); v('bass', 40, 0, 0.3, 0.4); break;
      case 'ice': for (let k = 0; k < 6; k++) v('bell', 96 - k * 2, k * 0.03, 0.2, 0.2); break;
      case 'wind': noise(0.6, 400, 0.5, 'bandpass', 2400); break;
      case 'light': for (let k = 0; k < 4; k++) v('bell', 88 + [0, 7, 12, 19][k], k * 0.05, 0.4, 0.25); noise(0.4, 6000, 0.25, 'highpass'); break;
      case 'chest': for (let k = 0; k < 4; k++) v('bell', 79 + [0, 4, 7, 12][k], k * 0.09, 0.3, 0.3); break;
      case 'levelup': for (let k = 0; k < 6; k++) v('brass', 67 + [0, 4, 7, 12, 7, 12][k], k * 0.1, 0.12, 0.35); break;
      case 'save': for (let k = 0; k < 3; k++) v('bell', 84 + [0, 7, 12][k], k * 0.12, 0.6, 0.3); break;
      case 'coin': v('bell', 95, 0, 0.1, 0.3); v('bell', 100, 0.07, 0.2, 0.3); break;
      case 'miss': noise(0.2, 2000, 0.3, 'highpass', 500); break;
      case 'encounter': for (let k = 0; k < 6; k++) v('brass', 57 + [0, 3, 7, 12, 15, 19][k], k * 0.05, 0.1, 0.35); noise(0.5, 400, 0.4, 'bandpass', 3000); break;
      case 'step': noise(0.05, 500, 0.08, 'lowpass'); break;
      case 'boost': v('bell', 91, 0, 0.12, 0.25); v('bell', 98, 0.04, 0.15, 0.2); break;
      case 'ko': v('brass', 45, 0, 0.3, 0.4); v('brass', 40, 0.15, 0.4, 0.4); break;
      case 'door': noise(0.4, 200, 0.6, 'lowpass', 60); v('bass', 36, 0, 0.4, 0.5); break;
    }
  }
}
