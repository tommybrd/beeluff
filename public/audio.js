'use strict';
// Bande-son originale de Bêêluff : musiques et bruitages sont fabriqués ici, sans aucun fichier audio.
// Chaque univers a son thème : une gamme, un tempo, une suite d'accords et des instruments.
// La mélodie est composée par tirage à graine fixe : toujours la même pour un univers donné.
const Snd = (() => {
  let ac = null, G = null, mode = 0, theme = '', heat = 0, step = 0, next = 0, song = null, force = false;
  const mid = n => 440 * 2 ** ((n - 69) / 12);
  const rng = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  function graph(c) {
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    const master = c.createGain(); master.gain.value = 0.85; master.connect(comp).connect(c.destination);
    const n = Math.floor(c.sampleRate * 1.5), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
    const rev = c.createConvolver(), wet = c.createGain(); rev.buffer = ir; wet.gain.value = 0.2; rev.connect(wet).connect(master);
    const bus = (v, w) => { const g = c.createGain(), s = c.createGain(); g.gain.value = v; s.gain.value = w; g.connect(master); g.connect(s).connect(rev); return g; };
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return { mus: bus(0.42, 0.6), sfx: bus(0.8, 0.35), noise };
  }
  function wake() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); G = graph(ac); G.mus.gain.value = mode ? 0 : 0.42; next = ac.currentTime + 0.1; setInterval(pump, 60); }
    if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
  }
  const ok = () => G && (force || ac.state === 'running');

  // --- Briques sonores ---
  function osc(f, t, d, v, o = {}) {
    const a = ac.createOscillator(), g = ac.createGain(), at = o.a || 0.005; a.type = o.type || 'sine'; a.frequency.setValueAtTime(f, t);
    if (o.to) a.frequency.exponentialRampToValueAtTime(o.to, t + (o.td || d)); if (o.detune) a.detune.value = o.detune;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + at);
    if (o.hold) { g.gain.setValueAtTime(v, t + Math.max(at, d * o.hold)); g.gain.linearRampToValueAtTime(0.0001, t + d); } else g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let out = a; if (o.lp) { const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; out.connect(f2); out = f2; }
    if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.4; lg.gain.value = f * o.vib; l.connect(lg).connect(a.frequency); l.start(t + 0.08); l.stop(t + d + 0.02); }
    out.connect(g).connect(o.bus || G.sfx); a.start(t); a.stop(t + d + 0.03);
  }
  function hiss(t, d, f, v, o = {}) {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = G.noise; s.loop = true; b.type = o.type || 'bandpass'; b.Q.value = o.q || 1;
    b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(b).connect(g).connect(o.bus || G.sfx); s.start(t, Math.random() * 0.8); s.stop(t + d + 0.03);
  }

  // --- Petit orchestre ---
  const I = {
    marimba(f, t, d, v) { osc(f, t, 0.42, v, { bus: G.mus }); osc(f * 3.93, t, 0.09, v * 0.32, { bus: G.mus }); },
    flute(f, t, d, v) { osc(f, t, Math.max(0.16, d), v * 0.75, { a: 0.035, hold: 0.7, vib: 0.006, bus: G.mus }); osc(f * 2, t, Math.max(0.14, d * 0.8), v * 0.13, { a: 0.03, bus: G.mus }); hiss(t, 0.07, f * 2, v * 0.16, { bus: G.mus, q: 3 }); },
    cloche(f, t, d, v) { osc(f, t, 1.3, v * 0.62, { bus: G.mus }); osc(f * 2.76, t, 0.6, v * 0.16, { bus: G.mus }); osc(f * 5.4, t, 0.18, v * 0.07, { bus: G.mus }); },
    accordeon(f, t, d, v) { const e = Math.max(0.13, d * 0.92); osc(f, t, e, v * 0.24, { type: 'sawtooth', lp: 1900, a: 0.02, hold: 0.8, detune: -7, bus: G.mus }); osc(f, t, e, v * 0.24, { type: 'sawtooth', lp: 1900, a: 0.02, hold: 0.8, detune: 8, bus: G.mus }); osc(f / 2, t, e, v * 0.16, { type: 'square', lp: 900, a: 0.02, hold: 0.8, bus: G.mus }); },
    luth(f, t, d, v) { osc(f, t, 0.34, v * 0.62, { type: 'triangle', bus: G.mus }); osc(f * 2.005, t, 0.2, v * 0.24, { type: 'sawtooth', lp: 2600, bus: G.mus }); },
    basse(f, t, d, v) { osc(f, t, Math.max(0.2, d), v, { type: 'triangle', lp: 700, a: 0.008, bus: G.mus }); osc(f, t, 0.1, v * 0.35, { bus: G.mus }); },
    nappe(f, t, d, v) { osc(f, t, d, v, { type: 'triangle', a: 0.12, hold: 0.7, bus: G.mus }); },
    gratte(f, t, d, v) { osc(f, t, 0.16, v, { type: 'triangle', bus: G.mus }); },
  };
  const D = {
    pied: t => osc(130, t, 0.17, 0.5, { to: 46, bus: G.mus }), caisse: t => { hiss(t, 0.11, 1900, 0.24, { bus: G.mus, q: 0.7 }); osc(210, t, 0.07, 0.14, { bus: G.mus }); },
    maraca: (t, v = 1) => hiss(t, 0.045, 7200, 0.1 * v, { type: 'highpass', bus: G.mus }), bois: (t, v = 1) => osc(930, t, 0.05, 0.16 * v, { bus: G.mus }), tambour: (t, v = 1) => osc(165, t, 0.24, 0.32 * v, { to: 92, bus: G.mus }),
    grelot: t => { hiss(t, 0.09, 9000, 0.07, { type: 'highpass', bus: G.mus }); osc(3520, t, 0.07, 0.025, { bus: G.mus }); },
  };

  // --- Thèmes ---  n : notes de la gamme · p : accords (degrés) · bar : doubles croches par mesure · dens : densité de la mélodie
  const MAJ = [0, 2, 4, 5, 7, 9, 11], TH = {
    menu: { bpm: 98, root: 65, n: MAJ, p: [0, 3, 1, 4, 0, 5, 3, 4], bar: 16, lead: 'marimba', comp: 'gratte', drum: 'doux', seed: 11, dens: 0.5, sw: 0.14 },
    pre: { bpm: 116, root: 67, n: MAJ, p: [0, 0, 3, 0, 5, 1, 4, 4], bar: 16, lead: 'flute', comp: 'gratte', drum: 'marche', seed: 29, dens: 0.55, sw: 0.16 },
    foret: { bpm: 102, root: 62, n: [0, 2, 3, 5, 7, 9, 10], p: [0, 3, 0, 6, 2, 3, 4, 0], bar: 16, lead: 'marimba', comp: 'gratte', drum: 'bois', seed: 47, dens: 0.6, sw: 0.2 },
    nuit: { bpm: 84, root: 57, n: [0, 2, 3, 5, 7, 8, 11], p: [0, 5, 3, 4, 0, 2, 5, 4], bar: 16, lead: 'cloche', comp: 'nappe', drum: 'pas', seed: 73, dens: 0.38, sw: 0 },
    hiver: { bpm: 94, root: 60, n: [0, 2, 4, 6, 7, 9, 11], p: [0, 1, 0, 4, 5, 1, 2, 4], bar: 12, lead: 'cloche', comp: 'gratte', drum: 'grelots', seed: 101, dens: 0.5, sw: 0 },
    sec: { bpm: 106, root: 62, n: [0, 1, 4, 5, 7, 8, 10], p: [0, 0, 1, 0, 3, 1, 6, 0], bar: 16, lead: 'luth', comp: 'gratte', drum: 'mains', seed: 139, dens: 0.62, sw: 0 },
    mer: { bpm: 112, root: 62, n: [0, 2, 4, 5, 7, 9, 10], p: [0, 6, 3, 0, 0, 4, 6, 0], bar: 12, lead: 'accordeon', comp: 'gratte', drum: 'valse', seed: 163, dens: 0.55, sw: 0 },
    fete: { bpm: 128, root: 60, n: MAJ, p: [0, 4, 5, 3, 1, 4, 0, 4], bar: 16, lead: 'accordeon', comp: 'gratte', drum: 'fanfare', seed: 197, dens: 0.66, sw: 0 },
  };
  function compose(k) {
    const S = TH[k], R = rng(S.seed), B = S.bar, beat = B === 12 ? 6 : 4;
    const rhythm = () => { const o = []; for (let s = 0; s < B; s++) { const w = s === 0 ? 0.95 : s % beat === 0 ? S.dens + 0.25 : s % 2 === 0 ? S.dens : 0.07; if (R() < w) o.push(s); } return o.length ? o : [0]; };
    const rA = rhythm(), rB = rhythm(), rC = rhythm(), bars = []; let cur = 4;
    [rA, rB, rA, rC, rA, rB, rC, [0, beat, beat * 2]].forEach((r, i) => {
      const ch = S.p[i], tones = [0, 2, 4, 7, 9, 11].map(x => x + ch).map(x => x > 10 ? x - 7 : x);
      if (i === 4) { bars.push(bars[0].map(q => ({ ...q }))); cur = bars[0][bars[0].length - 1].g; return; }
      bars.push(r.map((s, j) => {
        if (s % beat === 0) cur = tones.reduce((a, b) => Math.abs(b - cur - (R() - 0.5) * 3) < Math.abs(a - cur) ? b : a, tones[0]); else cur += R() < 0.5 ? 1 : -1;
        cur = Math.max(0, Math.min(10, cur)); if (i === 7 && j === r.length - 1) cur = 7;
        return { s, g: cur, d: ((r[j + 1] === undefined ? B : r[j + 1]) - s) };
      }));
    });
    return { ...S, k, bars, beat };
  }
  const note = (S, g, oct = 0) => mid(S.root + 12 * (oct + Math.floor(g / 7)) + S.n[((g % 7) + 7) % 7]);

  function drums(kind, s, t, B, h) {
    const o = s % 4 === 0;
    if (kind === 'doux') { if (s === 0 || s === 8) D.bois(t, 0.6); if (s % 4 === 2) D.maraca(t, 0.6); }
    if (kind === 'marche') { if (s === 0 || s === 8) D.pied(t); if (s === 4 || s === 12) D.caisse(t); if (s % 2 === 0) D.maraca(t, o ? 0.5 : 0.9); }
    if (kind === 'bois') { if (s === 0 || s === 10) D.tambour(t); if ([3, 6, 11, 14].includes(s)) D.bois(t, 0.8); if (o) D.maraca(t); }
    if (kind === 'pas') { if (s === 0) D.tambour(t, 0.7); if (s === 8) D.bois(t, 0.5); if (s === 14) D.maraca(t, 0.6); }
    if (kind === 'grelots') { if (s % 6 === 0) D.grelot(t); if (s === 0) D.tambour(t, 0.6); if (s % 6 === 4) D.maraca(t, 0.6); }
    if (kind === 'mains') { if (s === 0 || s === 6 || s === 10) D.tambour(t); if (s === 4 || s === 12) D.caisse(t); if (s % 2) D.maraca(t, 0.5); }
    if (kind === 'valse') { if (s === 0) D.pied(t); if (s === 4 || s === 8) D.maraca(t, 1.2); }
    if (kind === 'fanfare') { if (o) D.pied(t); if (s === 4 || s === 12) D.caisse(t); if (s % 4 === 2) D.maraca(t, 1.4); }
    if (h > 0 && s % 2 === 0) D.maraca(t, 0.8); if (h > 1 && (s === B - 4 || s === B - 2 || s === 0)) D.tambour(t, 0.8);
  }
  function play(S, n, t, len) {
    const B = S.bar, bar = Math.floor(n / B), s = n % B, i = bar % 8, turn = Math.floor(bar / 8) % 4, ch = S.p[i];
    const T3 = B === 12;
    drums(S.drum, s, t, B, heat);
    if (s === 0 || (!T3 && s === 8) || (T3 && S.drum !== 'valse' && s === 6)) I.basse(note(S, ch + (s ? 4 : 0), -2), t, len * 3.4, 0.4);
    if (S.comp === 'nappe') { if (s === 0) for (const g of [0, 2, 4]) I.nappe(note(S, ch + g, -1), t, len * B * 0.96, 0.055); if (s % 4 === 2) I.gratte(note(S, ch + [0, 2, 4, 2][s >> 2], 0), t, 0, 0.05); }
    else if (T3 ? s === 4 || s === 8 : s % 4 === 2) for (const g of [0, 2, 4]) I.gratte(note(S, ch + g, -1), t, 0, 0.085);
    // La mélodie se repose un tour sur quatre, puis revient avec une seconde voix.
    if (turn !== 2) for (const q of S.bars[i]) if (q.s === s) { I[S.lead](note(S, q.g), t, q.d * len * 0.9, 0.25); if (turn === 3 && s % S.beat === 0) I.marimba(note(S, q.g - 2), t, 0, 0.1); }
    if (turn === 2 && s % 4 === 0) I.marimba(note(S, ch + [0, 2, 4, 7][(s >> 2) % 4]), t, 0, 0.12);
  }
  function pump() {
    if (!ac || ac.state !== 'running' || mode || !theme) return;
    if (!song || song.k !== theme) { song = compose(theme); step = 0; next = Math.max(next, ac.currentTime + 0.25); }
    if (next < ac.currentTime) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.3) { const len = 60 / (song.bpm * (1 + heat * 0.06)) / 4; play(song, step, next + (step % 2 ? len * song.sw : 0), len); next += len; step++; }
  }
  // La musique s'efface un instant derrière les moments importants.
  function duck(v = 0.35, d = 0.9) { if (!ok() || mode) return; const p = G.mus.gain, t = ac.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(0.42 * v, t, 0.03); p.setTargetAtTime(0.42, t + d, 0.25); }
  const run = (notes, gap, inst, v = 0.3) => { const S = song || compose(theme || 'menu'), t = ac.currentTime; notes.forEach((g, i) => { const f = note(S, g); osc(f, t + i * gap, 0.4, v, { type: 'triangle' }); osc(f * 2, t + i * gap, 0.22, v * 0.3); }); };
  const fx = f => (...a) => { if (ok() && mode < 2) f(ac.currentTime, ...a); };

  const api = {
    wake,
    theme(k) { if (k !== theme) { theme = TH[k] ? k : 'pre'; heat = 0; } },
    heat(n) { heat = Math.min(2, n); },
    // 0 : tout · 1 : bruitages seuls · 2 : muet
    cycle() { mode = (mode + 1) % 3; if (G) { G.mus.gain.cancelScheduledValues(0); G.mus.gain.setTargetAtTime(mode ? 0 : 0.42, ac.currentTime, 0.05); next = ac.currentTime + 0.1; } return mode; },
    // Bêlement : voix en dents de scie, tremblement, deux formants.
    baa: fx(t => {
      const d = 0.42 + Math.random() * 0.3, p = 215 + Math.random() * 190, o = ac.createOscillator(), am = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(p * 0.88, t); o.frequency.linearRampToValueAtTime(p * 1.04, t + 0.07); o.frequency.linearRampToValueAtTime(p * 0.84, t + d);
      l.frequency.value = 8.5 + Math.random() * 3; lg.gain.value = 0.42; am.gain.value = 0.58; l.connect(lg).connect(am.gain); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.95, t + 0.045); g.gain.setValueAtTime(0.95, t + d - 0.13); g.gain.linearRampToValueAtTime(0.0001, t + d);
      for (const [f, q, v] of [[720, 5, 1], [1750, 7, 0.75], [2700, 8, 0.25]]) { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; bg.gain.value = v; o.connect(b).connect(bg).connect(am); }
      am.connect(g).connect(G.sfx); o.start(t); l.start(t); o.stop(t + d + 0.02); l.stop(t + d + 0.02);
    }),
    bite: fx(t => { hiss(t, 0.09, 700, 0.35, { to: 2600 }); hiss(t + 0.1, 0.05, 2600, 0.6, { q: 2 }); osc(240, t + 0.1, 0.09, 0.3, { type: 'square', to: 80, lp: 1600 }); }),
    // Mouton innocent : gros « boïng » élastique.
    bonk: fx(t => { osc(820, t, 0.06, 0.5); osc(150, t, 0.34, 0.8, { to: 330, td: 0.12, vib: 0.09 }); }),
    // Vrai mouton croqué : croquant, puis un petit « bêê » qui descend.
    eaten: fx(t => { hiss(t, 0.05, 2800, 0.55, { q: 2 }); hiss(t + 0.07, 0.05, 1900, 0.45, { q: 2 }); osc(430, t + 0.13, 0.5, 0.34, { type: 'sawtooth', to: 190, lp: 1300, a: 0.03, vib: 0.06 }); }),
    // Loup croqué : croquant, puis petite montée joyeuse.
    got: fx(t => { duck(); hiss(t, 0.05, 3000, 0.6, { q: 2 }); hiss(t + 0.07, 0.05, 2200, 0.5, { q: 2 }); run([0, 2, 4, 7], 0.075); }),
    miss: fx(t => { hiss(t, 0.22, 1500, 0.55, { to: 350, q: 1.4 }); osc(330, t + 0.1, 0.16, 0.26, { to: 210 }); }),
    out: fx(t => { duck(); [0, 0.13, 0.26, 0.42].forEach((a, i) => osc(420 * 0.84 ** i, t + a, i === 3 ? 0.55 : 0.16, 0.26, { type: 'sawtooth', lp: 1200, a: 0.02, vib: i === 3 ? 0.03 : 0 })); }),
    betray: fx(t => { osc(988, t, 0.1, 0.24, { type: 'square', lp: 3200 }); osc(1319, t + 0.1, 0.28, 0.24, { type: 'square', lp: 3200 }); }),
    clover: fx(t => { for (let i = 0; i < 3; i++) hiss(t + i * 0.06, 0.04, 3400, 0.22, { q: 2 }); run([4, 7], 0.08, 0, 0.22); }),
    gold: fx(t => run([7, 9, 11, 14], 0.06, 0, 0.17)),
    goldgot: fx(t => { duck(); run([0, 4, 7, 9, 11, 14], 0.06); }),
    // Cloche de vache.
    bell: fx(t => { duck(0.5, 0.7); for (const a of [0, 0.21]) { osc(562, t + a, 0.42, 0.24, { type: 'square', lp: 2400 }); osc(845, t + a, 0.34, 0.2, { type: 'square', lp: 3000 }); } }),
    whistle: fx(t => { duck(0.25, 1); for (const [a, d] of [[0, 0.13], [0.18, 0.62]]) { osc(2250, t + a, d, 0.2, { a: 0.015, hold: 0.85, vib: 0.022 }); hiss(t + a, d, 2300, 0.05, { q: 6 }); } }),
    wakeup: fx(t => run([0, 4, 7], 0.07, 0, 0.2)),
    caw: fx(t => { for (const a of [0, 0.21]) { osc(610, t + a, 0.17, 0.15, { type: 'sawtooth', to: 390, lp: 2100, a: 0.02 }); hiss(t + a, 0.15, 1500, 0.16, { q: 2 }); } }),
    howl: fx(t => { duck(0.3, 1.8); for (const [a, p] of [[0, 1], [0.4, 1.26]]) { osc(235 * p, t + a, 0.5, 0.2, { type: 'triangle', to: 470 * p, a: 0.12, hold: 0.95 }); osc(470 * p, t + a + 0.48, 1.05, 0.2, { type: 'triangle', to: 290 * p, a: 0.03, hold: 0.5, vib: 0.012 }); } }),
    growl: fx(t => { osc(88, t, 0.75, 0.34, { type: 'sawtooth', to: 62, lp: 620, a: 0.06, vib: 0.16 }); hiss(t, 0.7, 260, 0.45, { a: 0.1 }); }),
    crash: fx(t => { hiss(t, 0.3, 300, 0.9, { q: 0.7 }); osc(140, t, 0.3, 0.5, { to: 45 }); [0, 0.13, 0.26].forEach(a => osc(1250 + a * 900, t + 0.18 + a, 0.12, 0.1)); }),
    thunder: fx(t => { hiss(t, 0.12, 1800, 0.5, { q: 0.5 }); hiss(t + 0.05, 1.7, 130, 1.1, { q: 0.5 }); osc(62, t + 0.05, 1.2, 0.35, { to: 34 }); }),
    rain: fx(t => { hiss(t, 2.6, 5200, 0.13, { type: 'highpass', a: 0.5 }); }),
    wind: fx(t => { hiss(t, 2.9, 380, 0.42, { to: 1050, q: 1.6, a: 0.9 }); }),
    creak: fx(t => { osc(130, t, 0.55, 0.14, { type: 'sawtooth', to: 215, lp: 900, a: 0.1, vib: 0.05 }); hiss(t, 1.2, 420, 0.16, { a: 0.4 }); }),
    splat: fx(t => { osc(210, t, 0.16, 0.7, { to: 65 }); hiss(t, 0.13, 900, 0.8); }),
    pop: fx(t => { osc(210, t, 0.12, 0.26, { to: 640 }); osc(320, t + 0.11, 0.12, 0.2, { to: 960 }); }),
    mirage: fx(t => { duck(0.3, 1); run([0, 3, 6, 9, 12, 9, 6], 0.055, 0, 0.18); hiss(t, 0.7, 900, 0.16, { to: 5200, a: 0.2 }); }),
    dance: fx(t => { duck(0.6, 0.4); run([4, 7, 9, 7], 0.11, 0, 0.26); }),
    bark: fx(t => { duck(0.4, 0.7); for (const a of [0, 0.23]) { osc(330, t + a, 0.13, 0.36, { type: 'sawtooth', to: 165, lp: 1500 }); hiss(t + a, 0.09, 1000, 0.4); } }),
    item: fx(t => run([9, 11], 0.09, 0, 0.12)),
    power: fx(t => { duck(0.5, 0.6); osc(260, t, 0.28, 0.2, { type: 'triangle', to: 1050 }); run([4, 7, 9, 11], 0.07, 0, 0.22); }),
    fade: fx(t => osc(620, t, 0.26, 0.18, { type: 'triangle', to: 230 })),
    clang: fx(t => { for (const f of [523, 1310, 2093, 3170]) osc(f, t, 0.5, 0.16); hiss(t, 0.05, 4200, 0.4); }),
    chat: fx(t => { osc(740, t, 0.09, 0.2, { to: 880 }); osc(1110, t + 0.08, 0.14, 0.16); }),
    tap: fx(t => osc(620, t, 0.05, 0.3, { to: 820 })),
    go: fx(() => run([0, 4, 7, 11], 0.09, 0, 0.26)),
    win: fx(t => { duck(0.15, 1.5); run([0, 2, 4, 7, 4, 7, 9, 11], 0.105); }),
    lose: fx(t => { duck(0.2, 1.1); run([4, 3, 1, 0], 0.17, 0, 0.24); }),
    // Contrôle qualité : calcule un morceau ou un bruitage hors ligne et renvoie ses échantillons.
    async render(k, sec) {
      const keep = [ac, G, song, theme, heat, mode], c = new OfflineAudioContext(1, 44100 * sec, 44100); ac = c; G = graph(c); force = true; mode = 0;
      if (TH[k]) { const S = compose(k), len = 60 / S.bpm / 4; for (let n = 0, t = 0.05; t < sec - 0.3; n++, t += len) play(S, n, t, len); } else { theme = 'pre'; song = compose('pre'); api[k](); }
      const p = c.startRendering(); [ac, G, song, theme, heat, mode] = keep; force = false; return (await p).getChannelData(0);
    },
    themes: Object.keys(TH), compose,
  };
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend().catch(() => {}) : ac.resume().catch(() => {}); });
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  return api;
})();
