'use strict';
const { W, H, GATE, MAPS, SMILEYS, PHRASES, POWERS, MINI, publicMap } = require('./maps');

const SPEED = 108;          // identique pour les loups et les moutons
const TURN = 7;             // rad/s, identique aussi
const STEP16 = Math.PI / 8; // tout le monde se déplace sur 16 directions
const INTRO = 5, REVEAL = 8, GATE_AT = 60, HARD_LIMIT = 150;
const MAX_PLAYERS = 8;
const AI_NAMES = ['Croc', 'Museau', 'Filou', 'Gribouille', 'Ronchon', 'Zigzag', 'Moufle', 'Pistache'];
// Vrais loups : allure, puis visée (bande rouge), puis charge en ligne droite.
const BEAST = { stalk: 95, charge: 350, aim: 0.95, run: 0.9, hit: 50, lane: 330 };
const BM = { in: 0, stalk: 0, aim: 1, charge: 2, rest: 3, leave: 0 };
// Niveaux des loups automatiques : délai avant la 1re chasse, délai entre deux chasses, distance de vue,
// durée pendant laquelle ils retiennent un geste suspect, part des chasses fondées dessus, réflexe face aux vrais loups.
const AI = [
  { first: [24, 42], every: [20, 34], sight: 300, memory: 2, trust: 0.15, dodge: [0.35, 1.15] },
  { first: [12, 22], every: [8, 15], sight: 480, memory: 5, trust: 0.5, dodge: [0.12, 0.85] },
  { first: [8, 15], every: [4, 9], sight: 800, memory: 8, trust: 0.9, dodge: [0.08, 0.35] },
];
// Morsure : durée du bond, portée affichée, portée acceptée avec le retard réseau, distance de contact.
const BITE = { time: 0.65, reach: 118, trust: 180, touch: 62 };
const LAMP = 125, FALL = 1.35;
const ST = { idle: 0, walk: 1, bite: 2, ko: 3, dead: 4, exposed: 5, nap: 6 };

const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const quant = a => Math.round(a / STEP16) * STEP16;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const has = (p, k) => !!(p && p.pw && p.pw.k === k);
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

class Room {
  constructor(code) {
    this.code = code;
    this.players = new Map();
    this.nextPid = 1;
    this.phase = 'lobby';
    this.cfg = { maps: Object.keys(MAPS), target: 10, flock: 26, ai: 0, lvl: 1, pw: 1 };
    this.queue = [];
    this.ents = [];
    this.round = 0;
    this.t = 0;
    this.tick = 0;
    this.clock = 0;
    this.emptyFor = 0;
  }

  // ---------- Joueurs ----------
  humans() { return [...this.players.values()].filter(p => !p.ai); }
  host() { const h = this.humans(); return h.find(p => p.ws) || h[0]; }

  addPlayer({ name, token, ws, ai }) {
    // Un humain prend la place d'un loup automatique si la salle est pleine.
    if (this.players.size >= MAX_PLAYERS) {
      const bot = this.phase === 'lobby' && !ai && [...this.players.values()].find(p => p.ai);
      if (!bot) return null;
      this.players.delete(bot.id); this.cfg.ai--;
    }
    const used = new Set([...this.players.values()].map(p => p.color));
    let color = 0; while (used.has(color)) color++;
    const p = {
      id: this.nextPid++, name, token, ws: ws || null, ai: !!ai, color, score: 0, gain: 0,
      input: null, ent: null, alive: false, gone: 0, crow: { x: W / 2, y: H / 2 }, cawCd: 0, mask: 0, gz: 0, mini: 0, pw: null,
    };
    this.players.set(p.id, p);
    if (!ai) this.sendState();
    return p;
  }

  removePlayer(p) {
    this.detach(p);
    this.players.delete(p.id);
    this.sendState();
    if (this.phase === 'play') this.checkEnd();
  }

  rename(p, name) { if (!name || name === p.name) return; p.name = name; this.sendState(); }

  // Le mouton d'un joueur parti devient un vrai mouton.
  detach(p) {
    if (p.ent) { p.ent.p = null; p.ent = null; }
    p.alive = false;
  }

  setCfg(c) {
    if (this.phase !== 'lobby' || !c || typeof c !== 'object') return;
    if (Array.isArray(c.maps)) {
      const m = Object.keys(MAPS).filter(k => c.maps.includes(k));
      if (m.length) this.cfg.maps = m;
    }
    if ([5, 10, 15].includes(c.target)) this.cfg.target = c.target;
    if ([18, 26, 36].includes(c.flock)) this.cfg.flock = c.flock;
    if ([0, 1, 2].includes(c.lvl)) this.cfg.lvl = c.lvl;
    if ([0, 1].includes(c.pw)) this.cfg.pw = c.pw;
    if (Number.isInteger(c.ai)) {
      this.cfg.ai = clamp(c.ai, 0, Math.min(5, MAX_PLAYERS - this.humans().length));
      const bots = [...this.players.values()].filter(p => p.ai);
      while (bots.length > this.cfg.ai) this.players.delete(bots.pop().id);
      while (bots.length < this.cfg.ai) {
        const names = new Set(bots.map(b => b.name));
        bots.push(this.addPlayer({ name: AI_NAMES.find(n => !names.has(n)), ai: true }));
      }
    }
    this.sendState();
  }

  // ---------- Messages ----------
  send(p, m) { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); }
  all(m) { const s = JSON.stringify(m); for (const p of this.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s); }

  state() {
    const h = this.host();
    return {
      t: 'state', code: this.code, phase: this.phase, cfg: this.cfg, host: h ? h.id : 0, round: this.round,
      players: [...this.players.values()].map(p => ({
        id: p.id, name: p.name, color: p.color, score: p.score, ai: p.ai, on: p.ai || !!p.ws, alive: p.alive, mini: p.mini,
      })),
    };
  }
  sendState() { this.all(this.state()); }

  roundMsg(p) {
    return {
      ...publicMap(this.map), t: 'round', seed: this.seed,
      you: p.ent && p.alive ? p.ent.id : 0, mask: p.mask, intro: this.phase === 'intro' ? this.t : 0, round: this.round,
    };
  }

  // Un événement lié à un mouton n'est envoyé qu'à ceux qui peuvent le voir.
  event(m, ent) {
    for (const p of this.players.values()) if (p.ws && (!ent || this.sees(p, ent))) this.send(p, { t: 'ev', ...m });
  }
  caped(e) { return this.phase === 'play' && has(e.p, 'cape') && !e.dead; }
  sees(p, e) {
    if (e.p !== p && p.alive && this.caped(e)) return false;
    const s = MAPS[this.map].sight;
    if (!s || this.phase !== 'play' || this.flash > 0 || !p.alive || !p.ent) return true;
    return p.ent === e || dist(p.ent, e) < s || (MAPS[this.map].lights || []).some(l => dist(l, e) < l.r);
  }

  // ---------- Déroulé ----------
  start() {
    if (this.phase !== 'lobby' && this.phase !== 'final') return 'La partie est déjà lancée.';
    if (this.players.size < 2) return 'Il faut au moins 2 loups. Invite quelqu’un ou ajoute un loup automatique.';
    for (const p of this.players.values()) { p.score = 0; p.gain = 0; p.mini = 0; }
    this.round = 0; this.queue = [];
    this.startRound();
    return null;
  }

  toLobby() {
    this.phase = 'lobby'; this.ents = [];
    for (const p of this.players.values()) { p.ent = null; p.alive = false; }
    this.sendState();
  }

  startRound() {
    if (this.players.size < 2) return this.toLobby();
    if (!this.queue.length) {
      this.queue = shuffle([...this.cfg.maps]);
      if (this.queue.length > 1 && this.queue[0] === this.map) this.queue.push(this.queue.shift());
    }
    this.map = this.queue.shift();
    this.round++;
    this.seed = Math.floor(Math.random() * 1e9);
    this.phase = 'intro'; this.t = INTRO; this.elapsed = 0;
    this.call = null; this.lastCall = -1; this.nap = false; this.flash = 0;
    this.evT = this.map === 'enclos' ? 7 : this.map === 'sieste' ? 8 : 9;
    this.beasts = []; this.howl = null; this.visits = 0; if (MAPS[this.map].beasts) this.evT = 5;
    this.leaveT = 0; this.gateOpen = false; this.warned = false; this.reveal = null;

    this.resetExtras();
    const wolves = shuffle([...this.players.values()].filter(p => p.ai || p.ws));
    const n = this.cfg.flock + wolves.length;
    const ids = shuffle(Array.from({ length: n }, (_, i) => i + 1));
    this.ents = ids.map(id => this.makeEnt(id));
    this.ents.sort((a, b) => a.id - b.id);
    const slots = shuffle([...this.ents]);
    for (const p of this.players.values()) { p.ent = null; p.alive = false; p.mask = 0; p.gz = 0; p.gain = 0; p.input = null; p.pw = null; }
    wolves.forEach((p, i) => { p.ent = slots[i]; slots[i].p = p; p.alive = true; if (p.ai) p.ent.hunt.t = rand(...AI[this.cfg.lvl].first); });
    this.sendState();
    for (const p of this.players.values()) this.send(p, this.roundMsg(p));
  }

  freeSpot(margin = 34) {
    const obs = MAPS[this.map].obstacles;
    for (let i = 0; i < 60; i++) {
      const s = { x: rand(60, W - 60), y: rand(135, H - 50) };
      if (obs.every(o => dist(o, s) > o.r + margin)) return s;
    }
    return { x: rand(100, W - 100), y: rand(150, 200) };
  }

  makeEnt(id) {
    let s; for (let i = 0; i < 25; i++) { s = this.freeSpot(); if (this.ents.every(e => dist(e, s) > 70)) break; }
    const e = {
      id, x: s.x, y: s.y, h: quant(rand(0, 6.28)), v: 0, want: null, p: null,
      vx: 0, vy: 0, tp: 0, lit: 0, litCd: 0, off: 0, bite: 0, tgt: null, hit: false, cd: 0, ko: 0, dead: 0, expose: 0,
      b: { lt: 0, lr: 0.2, fd: 0, ft: 0, dodge: 0.4, mode: 'pause', t: rand(0, 2.6), aim: 0, goal: null, react: 0, nd: 0, wake: 0, leave: false },
      hunt: { t: rand(9, 18), target: null, left: 0, aim: 0 },
    };
    return e;
  }

  endRound(p, why) {
    if (this.phase !== 'play') return;
    if (p) p.gain += 2;
    this.dance = false; this.gust = 0; this.falls = []; this.golden = null; this.items = []; for (const q of this.players.values()) q.pw = null;
    this.phase = 'reveal'; this.t = REVEAL; this.nap = false; this.call = null;
    this.reveal = this.ents.filter(e => e.p).map(e => [e.id, e.p.id]);
    const gains = {};
    for (const q of this.players.values()) { gains[q.id] = q.gain; q.score += q.gain; q.gain = 0; }
    this.sendState();
    this.all({ t: 'end', winner: p ? p.id : 0, why, reveal: this.reveal, gains });
  }

  checkEnd() {
    const alive = [...this.players.values()].filter(p => p.alive);
    if (alive.length <= 1) this.endRound(alive[0] || null, 'last');
  }

  afterReveal() {
    const best = Math.max(...[...this.players.values()].map(p => p.score));
    const top = [...this.players.values()].filter(p => p.score === best);
    if (best >= this.cfg.target && top.length === 1) {
      this.phase = 'final'; this.sendState();
      this.all({ t: 'final', winner: top[0].id });
    } else this.startRound();
  }

  // ---------- Commandes ----------
  input(p, a) { p.input = typeof a === 'number' && isFinite(a) ? quant(a) : null; }

  // La cible vient du téléphone (celle qui est entourée à l'écran) : ce que le joueur voit est ce qu'il mord,
  // même avec du retard réseau. Le serveur vérifie seulement qu'elle est à portée.
  bite(p, id) {
    if (this.phase !== 'play') return;
    if (!p.alive) return this.caw(p);
    const e = p.ent;
    if (e.cd > 0 || e.ko > 0) return;
    const o = id ? this.ents.find(o => o.id === id) : null;
    e.tgt = o && o !== e && !o.dead && !(o.ko > 0) && dist(e, o) < (has(p, 'croc') ? 255 : BITE.trust) ? o : this.aimFor(e);
    // Sans mouton à portée, le bond peut viser un vrai loup.
    e.prey = e.tgt ? null : this.beasts.find(w => w.mode !== 'leave' && dist(e, w) < 135 && Math.abs(angDiff(Math.atan2(w.y - e.y, w.x - e.x), e.h)) < 1.2) || null;
    e.bite = BITE.time; e.hit = false; e.cd = has(p, 'croc') ? 0.9 : MAPS[this.map].cd || 2.4;
    if (has(p, 'cape')) this.lose(p);
    e.seen = this.elapsed;
    this.event({ k: 'bite', id: e.id }, e);
  }

  aimFor(e) {
    let best = null, score = 1e9; const reach = has(e.p, 'croc') ? 175 : BITE.reach;
    for (const o of this.ents) {
      if (o === e || o.dead || o.ko > 0) continue;
      const d = dist(e, o), off = Math.abs(angDiff(Math.atan2(o.y - e.y, o.x - e.x), e.h));
      if (d < 56 || (d < reach && off < 1.15)) { const v = d + off * 60; if (v < score) { score = v; best = o; } }
    }
    return best;
  }
  caw(p) {
    if (p.cawCd > 0) return;
    p.cawCd = 3; this.event({ k: 'caw', p: p.id });
    // Le cri du corbeau effraie les bêtes autour de lui. Les joueurs, eux, choisissent de fuir ou non.
    if (this.phase !== 'play') return;
    const busy = this.nap || this.dance || this.call !== null || this.lamps.length;
    for (const e of this.ents) {
      if (e.dead || e.ko > 0 || e.b.leave || (e.p && (!e.p.ai || busy)) || dist(e, p.crow) > 160) continue;
      e.b.sd = quant(Math.atan2(e.y - p.crow.y, e.x - p.crow.x) + rand(-0.4, 0.4)); e.b.sc = rand(0.7, 1.2); e.b.mode = 'pause'; e.b.t = rand(0.3, 1.6);
    }
  }
  // Chat : 60 caractères, 3 messages d'affilée puis un toutes les 1,5 s.
  // Un joueur éliminé voit tout le champ : pendant la manche, il n'a droit qu'aux réactions toutes prêtes, pour ne pas dénoncer les autres.
  chat(p, text) {
    const x = Array.from(String(text || '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60).join(''), now = Date.now();
    if (!x) return;
    if (this.phase === 'play' && !p.alive && !SMILEYS.includes(x) && !PHRASES.includes(x)) return this.send(p, { t: 'nochat', m: 'Éliminé : seulement les réactions toutes prêtes jusqu’à la fin de la manche.' });
    p.talk = Math.min(3, (p.talk === undefined ? 3 : p.talk) + (now - (p.talkAt || now)) / 1500); p.talkAt = now;
    if (p.talk < 1) return this.send(p, { t: 'nochat', m: 'Doucement, attends une seconde.' });
    p.talk--; this.all({ t: 'chat', p: p.id, x });
  }

  baa(p) {
    if (this.phase !== 'play' || !p.alive || p.cawCd > 0) return;
    p.cawCd = 0.7; this.event({ k: 'baa', id: p.ent.id }, p.ent);
  }

  strike(e, best) {
    const p = e.p;
    if (!best) {
      // Mordre un vrai loup le fait fuir… mais tout le monde a vu tes oreilles.
      const w = e.prey;
      if (w && w.mode !== 'leave' && dist(e, w) < 100) { w.mode = 'leave'; this.event({ k: 'brave' }); } else if (p) this.send(p, { t: 'ev', k: 'miss' });
      return;
    }
    if (best.p) this.kill(best, p);
    // Un vrai mouton croqué meurt : le troupeau diminue, et tout le monde a moins de cachettes.
    else { best.dead = 4; best.v = 0; best.bite = 0; this.event({ k: 'eaten', id: best.id }, best);
      // Mini-points : dix moutons croqués valent un point.
      if (p) { const up = ++p.mini >= MINI; if (up) { p.mini = 0; p.gain++; } this.send(p, { t: 'ev', k: 'oops', n: p.mini, up: up ? 1 : 0 }); }
    }
  }

  kill(o, by, beast) {
    const v = o.p;
    if (o.safe > this.elapsed) return;
    if (has(v, 'bouclier')) {
      o.safe = this.elapsed + 1.2; this.lose(v, 1); this.event({ k: 'clang', id: o.id }, o);
      if (by && by.ent) { Object.assign(by.ent, { ko: 2.2, v: 0, bite: 0 }); this.send(by, { t: 'ev', k: 'blocked' }); }
      return;
    }
    v.pw = null; v.alive = false; o.dead = 4; o.v = 0;
    v.crow.x = o.x; v.crow.y = o.y; v.input = null;
    if (by) { by.gain++; this.send(by, { t: 'ev', k: 'got', p: v.id }); }
    this.event({ k: 'out', id: o.id, p: v.id, w: beast ? 1 : 0 });
    this.sendState();
    this.checkEnd();
  }

  // ---------- Pouvoirs ----------
  lose(p, broken) { p.pw = null; this.send(p, { t: 'ev', k: 'pwend', b: broken || 0 }); }
  give(p, i) {
    p.pw = { k: POWERS[i].k, t: POWERS[i].s, n: 0 }; if (p.pw.k === 'croc') p.ent.cd = 0;
    this.send(p, { t: 'ev', k: 'power', i, s: POWERS[i].s });
  }
  powers(dt, wolves) {
    if (!this.cfg.pw) return;
    this.iT -= dt;
    if (this.iT <= 0) {
      this.iT = rand(8, 13);
      if (this.items.length < 2 && this.elapsed < 110) {
        const s = this.freeSpot(40), it = { x: clamp(s.x, this.B[0] + 20, this.B[2] - 20), y: clamp(s.y, this.B[1] + 25, this.B[3] - 20), i: Math.floor(Math.random() * POWERS.length), t: 13 };
        this.items.push(it); this.event({ k: 'item' });
        // Des moutons vont aussi le chercher : voir quelqu'un le prendre ne prouve rien.
        for (const e of shuffle(this.ents.filter(e => !e.b.leave && !e.dead && dist(e, it) < 400)).slice(0, 5)) if (Math.random() < 0.45) Object.assign(e.b, { goal: { x: it.x, y: it.y }, mode: 'walk', t: 9, aim: rand(0, 0.8), snack: it });
      }
    }
    for (const it of this.items) {
      it.t -= dt;
      const e = this.ents.find(e => !e.dead && !(e.ko > 0) && dist(e, it) < 34 && (e.p ? e.p.alive : e.b.snack === it)); if (!e) continue;
      it.t = 0; this.event({ k: 'took', x: Math.round(it.x), y: Math.round(it.y) }); if (e.p) this.give(e.p, it.i);
    }
    this.items = this.items.filter(it => it.t > 0);
    for (const e of wolves) {
      const w = e.p && e.p.pw; if (!w) continue;
      w.t -= dt; if (w.t <= 0) { this.lose(e.p); continue; }
      if (w.k === 'flair' && (w.n -= dt) <= 0) {
        w.n = 0.7; const o = wolves.filter(o => o !== e && o.p && o.p.alive).sort((a, b) => dist(a, e) - dist(b, e))[0];
        if (o) this.send(e.p, { t: 'ev', k: 'scent', a: Math.round(Math.atan2(o.y - e.y, o.x - e.x) * 100) / 100 });
      }
    }
  }

  betray(e) { e.expose = 2.2; e.seen = this.elapsed; this.event({ k: 'betray', id: e.id }, e); }

  // ---------- Cerveau des moutons ----------
  goal(e) {
    const m = MAPS[this.map];
    if (this.call !== null) {
      // Sous l'orage, chacun court vers l'abri le plus proche.
      const z = m.shelter ? m.zones.reduce((p, q) => dist(q, e) < dist(p, e) ? q : p) : m.zones[this.call], a = rand(0, 6.28), r = Math.sqrt(Math.random()) * z.r * 0.72;
      return { x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r };
    }
    if (m.portals && Math.random() < 0.25) { const p = pick(pick(m.portals)); return { x: p[0], y: p[1] }; }
    if (this.golden && Math.random() < 0.3) return { x: this.golden.x + rand(-40, 40), y: this.golden.y + rand(-30, 30) };
    if (m.patches && Math.random() < 0.6) {
      const z = pick(m.patches), a = rand(0, 6.28), r = rand(0, 48);
      return { x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r };
    }
    // Parfois un petit pas de côté, parfois une grande traversée.
    if (Math.random() < 0.35) {
      const a = rand(0, 6.28), r = rand(50, 170);
      const g = { x: clamp(e.x + Math.cos(a) * r, 60, W - 60), y: clamp(e.y + Math.sin(a) * r, 135, H - 50) };
      if (m.obstacles.every(o => dist(o, g) > o.r + 34)) return g;
    }
    return this.freeSpot();
  }

  think(e, dt) {
    const b = e.b;
    if (b.sc > 0 && !b.leave) { b.sc -= dt; e.want = b.sd; return; }
    if (this.beasts.length && !b.leave) {
      const f = this.flee(e, dt);
      if (f !== null) { e.want = f; b.mode = 'pause'; b.t = rand(0.1, 1.4); return; }
    }
    if (this.falls.length && !b.leave) {
      if (b.ft > 0) { b.ft -= dt; e.want = b.fd; return; }
      const f = this.falls.find(f => dist(f, e) < 78 && f.age > b.dodge * 0.8);
      if (f) { b.fd = quant(Math.atan2(e.y - f.y, e.x - f.x + 0.1)); b.ft = 0.45; b.mode = 'pause'; b.t = rand(0.1, 1.2); b.dodge = rand(0.12, 1.1); e.want = b.fd; return; }
    }
    if (this.lamps.length) {
      if (this.lamps.some(l => dist(l, e) < LAMP + 6)) { b.lt += dt; if (b.lt > b.lr) { e.want = null; return; } }
      else if (b.lt) { b.lt = 0; b.lr = rand(0.06, 0.34); }
    }
    if (this.nap) { b.nd -= dt; if (b.nd <= 0) { e.want = null; return; } }
    else if (b.wake > 0) { b.wake -= dt; e.want = null; return; }
    if (this.dance && !b.leave) {
      b.nd -= dt; if (b.nd > 0) return;
      b.aim -= dt; if (b.aim <= 0) { b.aim = rand(0.15, 0.4); e.want = quant(this.roundAngle(e)); }
      b.mode = 'pause'; b.t = rand(0, 1.6); return;
    }
    if (b.leave && !b.going) { b.going = true; b.goal = { ...GATE }; b.mode = 'walk'; b.t = 40; b.aim = 0; }
    if (b.react > 0) {
      b.react -= dt;
      if (b.react <= 0) { b.goal = this.goal(e); b.mode = 'walk'; b.t = 14; b.aim = 0; }
    }
    b.t -= dt;
    if (b.mode === 'pause') {
      e.want = null;
      if (b.t <= 0) {
        b.goal = this.goal(e); b.mode = 'walk'; b.aim = 0;
        b.t = Math.hypot(b.goal.x - e.x, b.goal.y - e.y) / SPEED + 1.5;
      }
      return;
    }
    b.aim -= dt;
    if (b.aim <= 0) { b.aim = rand(0.3, 1.1); e.want = quant(Math.atan2(clamp(b.goal.y, this.B[1], this.B[3]) - e.y, clamp(b.goal.x, this.B[0], this.B[2]) - e.x) + (b.leave ? rand(-0.4, 0.4) : 0)); }
    if (Math.hypot(b.goal.x - e.x, b.goal.y - e.y) < 26 || (b.t <= 0 && !b.leave) ||
        (!b.leave && this.call === null && Math.random() < dt * 0.05)) {
      if (b.leave) { e.gone = true; return; }
      b.mode = 'pause'; e.want = null;
      b.t = Math.random() < 0.3 ? rand(0.15, 0.6) : rand(0.8, 3.6);
    }
  }

  // Un loup automatique se comporte comme un mouton, et chasse de temps en temps.
  // Il ne connaît pas l'identité des joueurs : il se fie aux gestes suspects.
  thinkWolf(e, dt) {
    const h = e.hunt, L = AI[this.cfg.lvl];
    if (this.elapsed > 100) h.t = Math.min(h.t, 1.5);
    if (this.call !== null || this.nap || this.dance || this.lamps.some(l => dist(l, e) < LAMP + 12) || e.b.sc > 0 || this.beasts.length) { h.target = null; return this.think(e, dt); }
    if (!h.target) {
      h.t -= dt;
      if (h.t <= 0) {
        const near = this.ents.filter(o => o !== e && !o.dead && !o.ko && !this.caped(o) && dist(o, e) < L.sight);
        const sus = near.filter(o => o.seen !== undefined && this.elapsed - o.seen < L.memory);
        h.target = sus.length && Math.random() < L.trust ? pick(sus) : near.length ? pick(near) : null;
        h.left = 8; h.aim = 0;
        if (!h.target) h.t = 3;
      }
      return this.think(e, dt);
    }
    const o = h.target;
    h.left -= dt; h.aim -= dt;
    if (h.left <= 0 || o.dead || o.ko > 0 || o.gone) { h.target = null; h.t = rand(...L.every); return; }
    const a = Math.atan2(o.y - e.y, o.x - e.x);
    if (h.aim <= 0) { h.aim = 0.22; e.want = quant(a); }
    if (dist(e, o) < 68 && Math.abs(angDiff(a, e.h)) < 0.6) { this.bite(e.p, o.id); h.target = null; h.t = rand(...L.every); }
  }

  // ---------- Règles des nouveaux mondes ----------
  resetExtras() {
    const m = MAPS[this.map];
    this.B = [40, 104, W - 40, H - 28]; this.gust = 0; this.wS = 0; this.wT = 5; this.wDir = Math.random() < 0.5 ? -1 : 1;
    this.dance = false; this.dT = 6; this.falls = []; this.fT = 3; this.swapT = rand(11, 15); this.golden = null; this.gT = 6; this.items = []; this.iT = rand(6, 9);
    this.dog = m.dog ? { x: 410, y: 300, h: 1, t: 0, to: { x: 410, y: 600 }, near: 0, bark: 0 } : null;
    this.lamps = Array.from({ length: m.lamps || 0 }, (_, i) => ({ x: i ? 650 : 170, y: i ? 860 : 260, to: { x: 410, y: 580 } }));
  }

  // Cap à suivre pour tourner dans le sens des aiguilles d'une montre autour du centre.
  roundAngle(e) {
    const dx = e.x - 410, dy = e.y - 590, d = Math.hypot(dx, dy) || 1;
    return Math.atan2(dy, dx) + Math.PI / 2 + clamp((d - 260) / 130, -1, 1) * 0.75;
  }

  extras(dt) {
    const m = MAPS[this.map], wolves = this.ents.filter(e => e.p && e.p.alive);
    this.powers(dt, wolves);
    for (const e of wolves) if (e.litCd > 0) e.litCd -= dt;
    if (m.wind) {
      this.wT -= dt;
      if (this.wT <= 0) {
        if (this.wS === 0) { this.wS = 1; this.wT = m.wind.tilt ? 0.5 : 1; this.wDir = m.wind.tilt || Math.random() < 0.5 ? -this.wDir : this.wDir; this.event({ k: 'wind', d: this.wDir, tilt: m.wind.tilt || 0 }); }
        else if (this.wS === 1) { this.wS = 2; this.wT = m.wind.len; }
        else { this.wS = 0; this.wT = rand(...m.wind.calm); }
      }
      this.gust += ((this.wS === 2 ? m.wind.str * this.wDir : 0) - this.gust) * Math.min(1, dt * 3);
    }
    if (m.dance) {
      this.dT -= dt;
      if (this.dT <= 0 && !this.nap && (this.dance || this.elapsed < 105)) {
        this.dance = !this.dance;
        if (this.dance) { this.dT = rand(5.5, 8); this.dAge = 0; for (const e of this.ents) { e.b.nd = rand(0.2, 1); e.b.wake = 0; e.off = 0; e.caught = false; } this.event({ k: 'dance', s: this.dT }); }
        else { this.dT = rand(6, 10); this.evT = Math.max(this.evT, 3); this.event({ k: 'danced' }); }
      }
      if (this.dance) {
        this.dAge += dt;
        if (this.dAge > 1.6) for (const e of wolves) {
          const wrong = e.v < 20 || Math.cos(e.h - Math.atan2(e.y - 590, e.x - 410) - Math.PI / 2) < 0.1;
          e.off = wrong ? e.off + dt : Math.max(0, e.off - dt);
          if (e.off > 0.9 && !e.caught) { e.caught = true; this.betray(e); }
        }
      }
    }
    for (const l of this.lamps) {
      const d = dist(l, l.to);
      if (d < 12) l.to = Math.random() < 0.6 && this.ents.length ? { ...pick(this.ents) } : { x: rand(120, W - 120), y: rand(200, H - 120) };
      else { l.x += (l.to.x - l.x) / d * 105 * dt; l.y += (l.to.y - l.y) / d * 105 * dt; }
    }
    if (this.lamps.length) for (const e of wolves) {
      e.lit = this.lamps.some(l => dist(l, e) < LAMP) && e.v > 20 ? e.lit + dt : 0;
      if (e.lit > 0.6 && e.litCd <= 0) { e.litCd = 5; this.betray(e); }
    }
    if (m.fall) {
      this.fT -= dt;
      if (this.fT <= 0) {
        this.fT = m.fall.every * rand(0.7, 1.3);
        for (let i = 0; i < m.fall.n && this.falls.length < 8; i++) {
          const e = Math.random() < 0.55 && this.ents.length ? pick(this.ents) : { x: rand(70, W - 70), y: rand(150, H - 60) };
          this.falls.push({ x: clamp(e.x + rand(-45, 45), 50, W - 50), y: clamp(e.y + rand(-45, 45), 120, H - 40), age: 0 });
        }
      }
      for (const f of this.falls) {
        f.age += dt;
        if (f.age < FALL) continue;
        this.event({ k: 'splat', x: Math.round(f.x), y: Math.round(f.y) });
        for (const e of this.ents) if (!e.dead && dist(e, f) < 56) { e.ko = 2; e.v = 0; e.bite = 0; e.vx = e.vy = 0; }
      }
      this.falls = this.falls.filter(f => f.age < FALL);
    }
    if (m.swap) {
      this.swapT -= dt;
      if (this.swapT <= 0) {
        this.swapT = rand(12, 17);
        const free = shuffle(this.ents.filter(e => !e.p && !e.dead && !e.ko && !e.b.leave));
        if (free.length >= wolves.length) {
          this.event({ k: 'mirage' });
          for (const e of wolves) {
            const n = free.pop(), p = e.p;
            e.p = null; n.p = p; p.ent = n; n.cd = Math.max(n.cd, 0.8); n.want = null; n.hunt.t = rand(...AI[this.cfg.lvl].first) * 0.6;
            e.b.mode = 'pause'; e.b.t = rand(0.1, 1.8); e.bite = 0;
            this.send(p, { t: 'ev', k: 'swap', id: n.id });
          }
        }
      }
    }
    if (this.dog) {
      const g = this.dog, d = dist(g, g.to); g.t -= dt; if (g.bark > 0) g.bark -= dt;
      if (d < 40 || g.t <= 0) { const e = this.ents.length ? pick(this.ents) : g; g.to = { x: clamp(e.x + rand(-50, 50), 60, W - 60), y: clamp(e.y + rand(-50, 50), 130, H - 60) }; g.t = 9; }
      else if (g.bark <= 0) {
        g.h += clamp(angDiff(Math.atan2(g.to.y - g.y, g.to.x - g.x), g.h), -5 * dt, 5 * dt);
        g.x = clamp(g.x + Math.cos(g.h) * 125 * dt, 50, W - 50); g.y = clamp(g.y + Math.sin(g.h) * 125 * dt, 115, H - 40);
      }
      g.near = wolves.some(e => dist(e, g) < 105) ? g.near + dt : Math.min(g.near, 0) + (g.near < 0 ? dt : 0);
      if (g.near > 0.7) { g.near = -4; g.bark = 1.3; g.t = 0; this.event({ k: 'bark' }); }
    }
    if (m.gold) {
      this.gT -= dt;
      if (!this.golden && this.gT <= 0) {
        this.golden = this.freeSpot(50); this.gT = 13; this.event({ k: 'gold' });
        for (const e of this.ents) if (!e.b.leave && dist(e, this.golden) < 420 && Math.random() < 0.4) { e.b.goal = { x: this.golden.x + rand(-40, 40), y: this.golden.y + rand(-30, 30) }; e.b.mode = 'walk'; e.b.t = 9; e.b.aim = rand(0, 1); }
      } else if (this.golden) {
        if (this.gT <= 0) { this.golden = null; this.gT = rand(5, 9); }
        else for (const e of wolves) {
          if (e.p.ai) continue;
          if (dist(e, this.golden) > 52 || e.v > 5 || e.ko > 0) { e.p.gz = 0; continue; }
          e.p.gz += dt;
          if (e.p.gz > 1.4) { e.p.gz = 0; e.p.gain++; this.golden = null; this.gT = rand(6, 10); this.send(e.p, { t: 'ev', k: 'goldgot' }); this.event({ k: 'goldgone' }); break; }
        }
      }
    }
    if (m.shrink) {
      const k = clamp((this.elapsed - 8) / 62, 0, 1), a = [40, 104, W - 40, H - 28];
      this.B = a.map((v, i) => v + (m.shrink.to[i] - v) * k);
    }
    if (m.portals) for (const e of this.ents) {
      if (e.tp > 0) { e.tp -= dt; continue; }
      if (e.dead || e.b.leave) continue;
      for (const pr of m.portals) for (const i of [0, 1]) {
        if (e.tp > 0 || Math.hypot(e.x - pr[i][0], e.y - pr[i][1]) > 30) continue;
        e.x = pr[1 - i][0] + rand(-6, 6); e.y = pr[1 - i][1] + rand(-6, 6); e.tp = 3; e.b.mode = 'pause'; e.b.t = rand(0, 0.4);
        this.event({ k: 'pop', id: e.id }, e);
      }
    }
  }

  // Objets mobiles d'un monde, joints à chaque image.
  extraRows() {
    const x = {}, r = Math.round, m = MAPS[this.map];
    if (this.dog) x.d = [r(this.dog.x), r(this.dog.y), r(this.dog.h * 100) / 100, this.dog.bark > 0 ? 1 : 0];
    if (this.lamps.length) x.l = this.lamps.map(l => [r(l.x), r(l.y)]);
    if (this.falls.length) x.f = this.falls.map(f => [r(f.x), r(f.y), r(f.age / FALL * 100)]);
    if (this.golden) x.g = [r(this.golden.x), r(this.golden.y)];
    if (this.items.length) x.o = this.items.map(i => [r(i.x), r(i.y), i.i]);
    if (m.shrink) x.b = this.B.map(r);
    if (m.wind) x.w = r(this.gust);
    return x;
  }

  // ---------- Vrais loups ----------
  // Position d'un mouton par rapport à la bande de charge : distance devant et écart de côté.
  lane(w, e) {
    const dx = e.x - w.x, dy = e.y - w.y, c = Math.cos(w.h), s = Math.sin(w.h);
    return { along: dx * c + dy * s, side: dy * c - dx * s };
  }

  // Direction de fuite d'un mouton, ou null s'il ne se sent pas menacé.
  flee(e, dt) {
    const b = e.b;
    if (b.ft > 0) { b.ft -= dt; return b.fd; }
    for (const w of this.beasts) {
      if (w.mode === 'aim' || w.mode === 'charge') {
        const l = this.lane(w, e);
        if (l.along < -30 || l.along > BEAST.lane + 90 || Math.abs(l.side) > 80 || w.age < b.dodge) continue;
        let a = w.h + (l.side < 0 ? -1 : 1) * Math.PI / 2;
        const x = e.x + Math.cos(a) * 80, y = e.y + Math.sin(a) * 80;
        if (x < 40 || x > W - 40 || y < 104 || y > H - 28) a += Math.PI;
        b.fd = quant(a); b.ft = 0.4; return b.fd;
      }
      if (w.mode !== 'rest' && dist(w, e) < 150) {
        b.fd = quant(Math.atan2(e.y - w.y, e.x - w.x) + rand(-0.5, 0.5)); b.ft = rand(0.35, 0.8); return b.fd;
      }
    }
    return null;
  }

  callBeasts() {
    this.visits++;
    const n = this.visits > 1 ? 2 : 1, sides = shuffle([0, 1, 2]);
    this.howl = Array.from({ length: n }, (_, i) =>
      sides[i] === 0 ? { x: -90, y: rand(260, H - 200) } : sides[i] === 1 ? { x: W + 90, y: rand(260, H - 200) } : { x: rand(160, W - 160), y: H + 90 });
    this.evT = 2.4;
    this.event({ k: 'howl', at: this.howl.map(p => [Math.round(p.x), Math.round(p.y)]), s: this.evT });
  }

  stepBeasts(dt) {
    const obs = MAPS[this.map].obstacles, play = this.phase === 'play';
    for (const w of this.beasts) {
      w.t -= dt; w.age += dt;
      if (!play) w.mode = 'leave';
      let v = 0;
      if (w.mode === 'in') {
        v = 170;
        if (w.x > 70 && w.x < W - 70 && w.y < H - 70) { w.mode = 'stalk'; w.t = rand(1, 2.2); w.target = null; }
      } else if (w.mode === 'stalk') {
        if (!w.target || w.target.dead || w.target.ko > 0 || w.target.gone) {
          // Il choisit parmi les plus proches, sans savoir qui est un joueur.
          const near = this.ents.filter(e => !e.dead && !e.ko && !e.gone).sort((a, b) => dist(a, w) - dist(b, w)).slice(0, 5);
          w.target = near.length ? pick(near) : null;
        }
        if (!w.target) w.mode = 'leave';
        else {
          const a = Math.atan2(w.target.y - w.y, w.target.x - w.x);
          w.h += clamp(angDiff(a, w.h), -3.5 * dt, 3.5 * dt); v = BEAST.stalk;
          if (w.t <= 0 && dist(w, w.target) < 280 && Math.abs(angDiff(a, w.h)) < 0.3) {
            w.mode = 'aim'; w.t = BEAST.aim; w.age = 0; w.h = a;
            for (const e of this.ents) e.b.dodge = e.p && e.p.ai ? rand(...AI[this.cfg.lvl].dodge) : rand(0.12, 0.85);
            this.event({ k: 'growl' });
          }
        }
      } else if (w.mode === 'aim') { if (w.t <= 0) { w.mode = 'charge'; w.t = BEAST.run; } }
      else if (w.mode === 'charge') {
        v = BEAST.charge;
        for (const e of [...this.ents]) {
          if (this.phase !== 'play') break;
          if (e.dead || e.ko > 0 || dist(e, w) > BEAST.hit) continue;
          if (e.p && e.p.alive) this.kill(e, null, true);
          else { e.ko = 3.2; e.v = 0; e.bite = 0; this.event({ k: 'bonk', id: e.id }, e); }
        }
        if (w.t <= 0) { w.mode = 'rest'; w.t = 1; }
      } else if (w.mode === 'rest') {
        if (w.t <= 0) { w.mode = --w.left > 0 ? 'stalk' : 'leave'; w.t = rand(0.5, 1.4); w.target = null; }
      } else {
        const a = w.x < W / 2 ? Math.PI : 0;
        w.h += clamp(angDiff(a, w.h), -5 * dt, 5 * dt); v = 210;
      }
      w.x += Math.cos(w.h) * v * dt; w.y += Math.sin(w.h) * v * dt;
      if (w.mode === 'in' || w.mode === 'leave') continue;
      for (const o of obs) {
        const d = dist(o, w), m = o.r + 36;
        if (d < m && d > 0.01) {
          w.x = o.x + (w.x - o.x) / d * m; w.y = o.y + (w.y - o.y) / d * m;
          if (w.mode === 'charge') { w.mode = 'rest'; w.t = 2; this.event({ k: 'crash', x: Math.round(w.x), y: Math.round(w.y) }); }
        }
      }
      w.x = clamp(w.x, 55, W - 55); w.y = clamp(w.y, 120, H - 45);
    }
    this.beasts = this.beasts.filter(w => w.mode !== 'leave' || (w.x > -110 && w.x < W + 110));
  }

  // ---------- Simulation ----------
  step(dt) {
    this.clock += dt; this.tick++;
    for (const p of this.humans()) {
      if (!p.ws) {
        p.gone += dt;
        if (p.gone > 20) this.removePlayer(p);
      }
    }
    if (this.phase === 'lobby' || this.phase === 'final') return;
    this.t -= dt;
    if (this.phase === 'intro') { if (this.t <= 0) { this.phase = 'play'; this.sendState(); } }
    else {
      if (this.phase === 'play') { this.elapsed += dt; this.rules(dt); if (this.phase === 'play') this.extras(dt); }
      this.move(dt);
      if (this.beasts.length) this.stepBeasts(dt);
      if (this.phase === 'reveal' && this.t <= 0) return this.afterReveal();
    }
    if (this.tick % 2 === 0) this.snapshot();
  }

  rules(dt) {
    const m = MAPS[this.map];
    this.evT -= dt;
    if (m.zones && this.evT <= 0 && (this.call !== null || this.elapsed < 105)) {
      if (this.call === null) {
        do { this.call = Math.floor(Math.random() * 3); } while (this.call === this.lastCall);
        this.lastCall = this.call; this.evT = 11.5;
        for (const e of this.ents) if (!e.b.leave) e.b.react = rand(0.25, 1.7);
        this.event({ k: m.shelter ? 'rain' : 'call', z: this.call, s: this.evT });
      } else {
        const z = m.zones[this.call]; this.call = null; this.evT = rand(4, 7);
        this.event({ k: 'called' });
        for (const e of this.ents) {
          if (e.p && e.p.alive && (m.shelter ? m.zones.every(q => dist(e, q) > q.r + 12) : dist(e, z) > z.r + 12)) this.betray(e);
          e.b.mode = 'pause'; e.b.t = rand(0, 2.5);
        }
      }
    }
    if (m.nap && this.evT <= 0 && !this.dance) {
      this.nap = !this.nap;
      if (this.nap) {
        this.evT = rand(2.8, 4.6); this.napAge = 0;
        for (const e of this.ents) { e.b.nd = rand(0.15, 0.6); e.caught = false; }
        this.event({ k: 'nap' });
      } else {
        this.evT = rand(7, 12);
        for (const e of this.ents) e.b.wake = rand(0, 1.7);
        this.event({ k: 'wake' });
      }
    }
    if (this.nap) {
      this.napAge += dt;
      if (this.napAge > 0.9) for (const e of this.ents) {
        if (e.p && e.p.alive && !e.caught && e.v > 20) { e.caught = true; this.betray(e); }
      }
    }
    if (m.sight && !m.lights) {
      if (this.flash > 0) this.flash -= dt;
      if (this.evT <= 0) { this.evT = rand(10, 16); this.flash = 0.9; this.event({ k: 'flash' }); }
    }
    if (m.beasts && this.evT <= 0) {
      if (this.howl) {
        this.beasts = this.howl.map((p, i) => ({
          id: i + 1, x: p.x, y: p.y, h: Math.atan2(H / 2 - p.y, W / 2 - p.x), mode: 'in', t: 0, age: 0, left: this.howl.length > 1 ? 2 : 3, target: null,
        }));
        this.howl = null; this.evT = rand(5, 8);
      } else if (this.beasts.length) this.evT = rand(4, 7);
      else this.callBeasts();
    }
    if (m.patches) for (const p of [...this.players.values()]) {
      if (!p.alive || p.ai || this.phase !== 'play') continue;
      const i = m.patches.findIndex(z => dist(z, p.ent) < 64);
      if (i < 0 || p.mask & (1 << i) || p.ent.v > 5) { p.gz = 0; continue; }
      p.gz += dt;
      if (p.gz >= 1.6) {
        p.gz = 0; p.mask |= 1 << i;
        this.send(p, { t: 'ev', k: 'clover', mask: p.mask });
        const c = m.patches.filter((_, j) => p.mask & (1 << j)).length;
        if (c === m.patches.length) return this.endRound(p, 'clover');
        if (c === m.patches.length - 1 && !this.warned) { this.warned = true; this.event({ k: 'almost' }); }
      }
    }
    // Fin de manche : le troupeau rentre, il ne reste bientôt que les loups.
    if (this.elapsed > GATE_AT) {
      if (!this.gateOpen) { this.gateOpen = true; this.event({ k: 'gate' }); }
      this.leaveT -= dt;
      if (this.leaveT <= 0) {
        this.leaveT = 46 / this.cfg.flock;
        const c = this.ents.filter(e => !e.p && !e.b.leave);
        if (c.length) pick(c).b.leave = true;
      }
    }
    if (this.elapsed > HARD_LIMIT) this.endRound(null, 'time');
    if (Math.random() < dt * 0.4) {
      const s = this.ents.filter(e => !e.p && !e.ko && !e.dead);
      if (s.length) { const e = pick(s); this.event({ k: 'baa', id: e.id }, e); }
    }
  }

  move(dt) {
    const m = MAPS[this.map], obs = m.obstacles, S = SPEED * (m.speed || 1), B0 = [40, 104, W - 40, H - 28];
    for (const p of this.players.values()) {
      if (p.cawCd > 0) p.cawCd -= dt;
      if (!p.alive && !p.ai && p.input !== null) {
        p.crow.x = clamp(p.crow.x + Math.cos(p.input) * 330 * dt, 30, W - 30);
        p.crow.y = clamp(p.crow.y + Math.sin(p.input) * 330 * dt, 60, H - 20);
      }
    }
    for (const e of [...this.ents]) {
      if (e.cd > 0) e.cd -= dt;
      if (e.expose > 0) e.expose -= dt;
      if (e.dead) { e.dead = Math.max(0.001, e.dead - dt); continue; }
      if (e.ko > 0) { e.ko -= dt; continue; }
      if (e.bite > 0) {
        e.bite -= dt;
        const age = BITE.time - e.bite, o = e.tgt && !e.tgt.dead && !e.tgt.gone && !(e.tgt.ko > 0) ? e.tgt : e.prey;
        e.v = 0; e.vx = e.vy = 0;
        if (!e.hit) {
          // Le bond suit la cible : elle ne s'échappe que si elle est vraiment partie.
          if (o) e.h = Math.atan2(o.y - e.y, o.x - e.x);
          const d = o ? dist(e, o) : 999;
          if (d > 46) { const q = Math.min(o ? d - 44 : 99, 520 * dt); e.x += Math.cos(e.h) * q; e.y += Math.sin(e.h) * q; }
          if ((o && age > 0.08 && d < BITE.touch) || age >= (o ? 0.32 : 0.16)) {
            e.hit = true;
            if (this.phase === 'play') this.strike(e, e.prey ? null : o ? (d < 90 ? o : null) : this.aimFor(e));
          }
        }
      } else {
        const p = e.p;
        if (p && p.alive && p.ai) this.thinkWolf(e, dt);
        else if (p && p.alive && p.ws && this.phase === 'play') e.want = p.input;
        else if (!p || p.alive) this.think(e, dt);
        const go = e.want !== null, V = has(p, 'turbo') ? S * 1.6 : S;
        const slow = m.mud && m.mud.some(z => dist(z, e) < z.r) ? 0.48 : 1;
        e.v = clamp(e.v + (go ? 1 : -1) * V * 7 * dt, 0, V);
        if (go) e.h += clamp(angDiff(e.want, e.h), -TURN * dt, TURN * dt);
        const vx = Math.cos(e.h) * e.v * slow, vy = Math.sin(e.h) * e.v * slow, k = m.ice ? Math.min(1, dt * 1.5) : 1;
        e.vx += (vx - e.vx) * k; e.vy += (vy - e.vy) * k; e.x += e.vx * dt; e.y += e.vy * dt;
      }
    }
    this.ents = this.ents.filter(e => !e.gone && !(e.dead && e.dead <= 0.001));
    const E = this.ents, k = Math.min(1, dt * 4);
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
      const a = E[i], b = E[j];
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 < 46 * 46 && d2 > 0.01) {
        const d = Math.sqrt(d2), f = (46 - d) * 0.5 * k / d;
        a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f;
      }
    }
    for (const e of E) {
      if (this.gust && !e.dead) e.x += this.gust * dt;
      if (m.flow && !e.dead && e.y > m.flow.y0 && e.y < m.flow.y1) e.x += m.flow.v * dt;
      for (const o of obs) {
        const d = dist(o, e), q = o.r + 24;
        if (d < q && d > 0.01) { e.x = o.x + (e.x - o.x) / d * q; e.y = o.y + (e.y - o.y) / d * q; }
      }
      const B = e.b.leave ? B0 : this.B;
      e.x = clamp(e.x, B[0], B[2]); e.y = clamp(e.y, B[1], B[3]);
    }
  }

  status(e) {
    if (e.dead) return ST.dead;
    if (e.ko > 0) return ST.ko;
    if (e.bite > 0) return ST.bite;
    if (e.expose > 0) return ST.exposed;
    if (this.nap && e.v < 5) return ST.nap;
    return e.v > 5 ? ST.walk : ST.idle;
  }

  beastRows() { return this.beasts.map(w => [w.id, Math.round(w.x), Math.round(w.y), Math.round(w.h * 100) / 100, BM[w.mode]]); }

  snapshot() {
    const rows = this.ents.map(e => {
      const r = [e.id, Math.round(e.x), Math.round(e.y), Math.round(e.h * 100) / 100, this.status(e)];
      if (e.dead && e.p) r.push(e.p.id);
      return r;
    });
    const crows = this.humans().filter(p => !p.alive && p.ws).map(p => [p.id, Math.round(p.crow.x), Math.round(p.crow.y)]);
    const base = { t: 's', n: Math.round(this.clock * 1000), l: this.flash > 0 ? 1 : 0, c: crows };
    if (this.beasts.length) base.w = this.beastRows();
    base.x = this.extraRows();
    let full = null;
    for (const p of this.players.values()) {
      if (!p.ws || p.ws.readyState !== 1 || p.ws.bufferedAmount > 60000) continue;
      if (p.alive && this.phase === 'play' && ((MAPS[this.map].sight && this.flash <= 0) || this.ents.some(e => e.p !== p && this.caped(e)))) {
        // Le brouillard est appliqué ici : le téléphone ne reçoit même pas les moutons cachés.
        p.ws.send(JSON.stringify({ ...base, e: rows.filter((_, i) => this.sees(p, this.ents[i])) }));
      } else p.ws.send(full || (full = JSON.stringify({ ...base, e: rows })));
    }
  }
}
module.exports = { Room, MAX_PLAYERS, ST };
