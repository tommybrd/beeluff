'use strict';
// Réseau de la version « page Claude ». Le téléphone qui crée la partie fait tourner les règles
// (engine.js) ; les autres lisent son état et envoient leurs commandes par la présence « room ».
// makeSocket() imite un WebSocket, pour que client.js soit le même que dans la version Wi-Fi.
(() => {
  const { Room, MAPS, publicMap } = window.Engine;
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', STEP = Math.PI / 8, T = Math.PI * 2;
  const P2P = !!window.PAGES;
  const lobby = P2P ? Promise.resolve(window.P2P || null) : window.claude && claude.use ? claude.use('room').catch(() => null) : Promise.resolve(null);
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => A[b & 63]).join('');
  const clean = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || 'Loup';
  const roomName = c => 'bl-' + c.toLowerCase();
  const quiet = p => p && p.catch && p.catch(() => {});
  const num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;

  // Un mouton = 7 caractères : numéro, x, y, direction, état.
  const pack = rows => rows.map(r => A[r[0] & 63] + A[r[1] >> 6] + A[r[1] & 63] + A[r[2] >> 6] + A[r[2] & 63] + A[((Math.round(r[3] / T * 64) % 64) + 64) % 64] + A[r[4]]).join('');
  function unpack(s) {
    const o = []; if (typeof s !== 'string') return o;
    for (let i = 0; i + 7 <= s.length && o.length < 60; i += 7) {
      const v = [...s.slice(i, i + 7)].map(c => A.indexOf(c)); if (v.includes(-1)) continue;
      o.push([v[0], v[1] * 64 + v[2], v[3] * 64 + v[4], v[5] / 64 * T, v[6]]);
    }
    return o;
  }

  // ---------- Celui qui héberge ----------
  class HostRoom extends Room {
    constructor(code) { super(code); this.seq = 0; this.ring = []; this.net = null; this.pub = {}; }
    push(m, to) { this.ring.push({ q: ++this.seq, a: this.clock, m, to }); }
    event(m, ent) { this.casting = true; super.event(m, ent); this.casting = false; this.push({ t: 'ev', ...m }); }
    send(p, m) {
      super.send(p, m);
      if (this.casting || !p.peer) return;
      if (m.t === 'nochat') { this.push(m, p.id); if (this.phase === 'lobby' || this.phase === 'final') this.flushEvents(); return; }
      if (m.t === 'ev') this.push(m, p.id);
      if (m.k === 'clover' || m.k === 'swap' || m.t === 'round') this.setRound();
    }
    all(m) { super.all(m); if (m.t === 'end' || m.t === 'final') this.push(m);
      if (m.t === 'chat') {
        // Au plus 5 messages dans l'envoi, pour rester sous la limite de taille ; hors manche il n'y a pas d'image, on publie tout de suite.
        this.push(m); const c = this.ring.filter(e => e.m.t === 'chat'); if (c.length > 5) this.ring = this.ring.filter(e => e !== c[0]);
        if (this.phase === 'lobby' || this.phase === 'final') this.flushEvents();
      } if (m.t === 'state') this.setState(); }
    put(o) { Object.assign(this.pub, o); if (this.net) quiet(this.net.presence(o)); }
    setState() {
      const s = this.state();
      this.put({ host: 1, st: { p: s.phase, c: s.cfg, h: s.host, r: s.round, l: s.players.map(p => [p.id, p.name, p.color, p.score, +p.ai, +p.on, +p.alive, this.players.get(p.id).peer || '', p.mini]) } });
      this.onstate && this.onstate(s);
    }
    setRound() {
      const ps = [...this.players.values()];
      this.put({ rd: { m: this.map, r: this.round, s: this.seed, i: this.phase === 'intro' ? Math.round(this.t * 100) / 100 : 0, y: ps.filter(p => p.alive && p.ent && !p.ai).map(p => [p.id, p.ent.id, p.mask]) } });
    }
    snapshot() {
      super.snapshot();
      if (!this.net) return;
      this.ring = this.ring.filter(e => this.clock - e.a < 2.5).slice(-14);
      const rows = this.ents.map(e => [e.id, Math.round(e.x), Math.round(e.y), e.h, this.status(e) + (this.caped(e) ? 8 : 0)]);
      this.put({
        sn: { n: Math.round(this.clock * 1000), l: this.flash > 0 ? 1 : 0, e: pack(rows), d: this.ents.filter(e => e.dead && e.p).map(e => [e.id, e.p.id]),
          c: this.humans().filter(p => !p.alive && p.ws).map(p => [p.id, Math.round(p.crow.x), Math.round(p.crow.y)]), w: this.beastRows(), x: this.extraRows() },
        ev: this.ring.map(e => e.to ? [e.q, e.m, e.to] : [e.q, e.m]),
      });
    }
    // Hors manche il n'y a pas d'image : on publie quand même les événements de fin.
    flushEvents() { this.put({ ev: this.ring.slice(-6).map(e => e.to ? [e.q, e.m, e.to] : [e.q, e.m]) }); }
  }

  function host(sock, name) {
    const code = Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPRSTUVWXYZ'[Math.floor(Math.random() * 21)]).join('');
    const r = new HostRoom(code), say = m => sock.deliver(m);
    const me = r.addPlayer({ name: clean(name), token: uid(), ws: { readyState: 1, bufferedAmount: 0, send: s => say(JSON.parse(s)) } });
    say({ t: 'joined', me: me.id, token: me.token, code, lan: '', local: 1 }); r.sendState();
    let last = performance.now(), main = null, over = false;
    const timer = setInterval(() => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const before = r.phase;
      try { r.step(dt); } catch (e) { console.error(e); r.toLobby(); }
      if (r.phase === 'final' && before !== 'final') r.flushEvents();
    }, 25);

    const advert = () => { if (main && !over) quiet(main.presence({ open: { c: code, n: me.name, p: r.players.size, s: r.phase === 'lobby' ? 0 : 1 } })); };
    r.onstate = advert;
    const refused = {};
    function peers(list, left) {
      for (const q of list) {
        if (q.sameTab || q.kind !== 'viewer') continue;
        const d = q.presence; if (typeof d.k !== 'string' || !d.k) continue;
        let p = r.humans().find(x => x !== me && x.token === d.k);
        if (d.bye) { if (p) r.removePlayer(p); continue; }
        if (!p) {
          if (refused[q.peer]) continue;
          p = r.addPlayer({ name: clean(d.n), token: d.k.slice(0, 40), ws: null });
          if (!p) { refused[q.peer] = 1; r.put({ no: Object.keys(refused).slice(-6) }); continue; }
        }
        if (p.peer !== q.peer || !p.ws) {
          p.peer = q.peer; p.gone = 0; p.nb = num(d.b); p.nm = num(d.m); p.nc = Array.isArray(d.c) ? num(d.c[0]) : 0; p.input = null;
          p.ws = { readyState: 1, bufferedAmount: 0, send() {} };
          r.sendState(); if (r.map && r.phase !== 'lobby') r.setRound();
        }
        if (typeof d.r === 'string') r.rename(p, clean(d.r));
        const i = num(d.i, -1); r.input(p, i < 0 ? null : i * STEP);
        if (num(d.b) > p.nb) { p.nb = num(d.b); r.bite(p, num(d.bt)); }
        if (Array.isArray(d.c) && num(d.c[0]) > p.nc) { p.nc = num(d.c[0]); if (typeof d.c[1] === 'string') r.chat(p, d.c[1].slice(0, 300)); }
        if (num(d.m) > p.nm) { p.nm = num(d.m); r.baa(p); }
      }
      for (const q of left) { const p = r.humans().find(x => x.peer === q.peer && x !== me); if (p && p.ws) { p.ws = null; p.gone = 0; p.input = null; r.sendState(); } }
    }
    (async () => {
      main = await lobby; if (!main || over) return;
      for (let n = 0; n < 4 && !over; n++) {
        try {
          const g = await (P2P ? main.join(roomName(code), true) : main.join(roomName(code))); if (over) return quiet(g.leave());
          r.net = g; r.sendState(); quiet(g.presence(r.pub)); advert();
          g.onPeers(c => peers(c.peers, c.left), () => { r.net = null; say({ t: 'warn', m: 'La connexion avec les autres téléphones est coupée.' }); });
          return;
        } catch (e) { if (e && e.code === 'not_permitted') break; await new Promise(z => setTimeout(z, 1500)); }
      }
      if (!over) say({ t: 'warn', m: 'Les autres ne peuvent pas rejoindre pour l’instant. Tu peux jouer avec des loups automatiques.' });
    })();

    return {
      get(m) {
        if (m.t === 'i') r.input(me, m.a); else if (m.t === 'b') r.bite(me, num(m.id)); else if (m.t === 'm') r.baa(me); else if (m.t === 'say') r.chat(me, m.x);
        else if (m.t === 'name') r.rename(me, clean(m.name));
        else if (m.t === 'cfg') r.setCfg(m.cfg);
        else if (m.t === 'start') { const e = r.start(); if (e) say({ t: 'err', m: e }); }
        else if (m.t === 'lobby') { if (r.phase === 'final') r.toLobby(); }
        else if (m.t === 'leave') { this.stop(); say({ t: 'left' }); }
      },
      stop() {
        if (over) return; over = true; clearInterval(timer);
        if (main) quiet(main.presence({ open: null }));
        const g = r.net; r.net = null; if (g) { quiet(g.presence({ over: 1 })); setTimeout(() => quiet(g.leave()), 400); }
      },
    };
  }

  // ---------- Ceux qui rejoignent ----------
  function guest(sock, m) {
    const code = String(m.code || '').toUpperCase(), token = m.token || uid(), say = x => sock.deliver(x);
    let g = null, peer = null, me = 0, seq = -1, st = '', rd = '', data = null, snapN = -1, vis = null, over = false, away = 0, b = 0, z = 0, said = 0;
    const end = t => { if (over) return; api.stop(); say({ t: 'err', m: t, gone: 1 }); };
    const wait = setTimeout(() => { if (!me) end('Aucune partie avec ce code. Vérifie les 4 lettres, ou demande à l’hôte de rouvrir la page.'); }, P2P ? 25000 : 9000);
    function roundMsg(q) {
      const M = MAPS[q.m]; if (!M) return null; const y = (q.y || []).find(v => v[0] === me);
      return { ...publicMap(q.m), t: 'round', seed: num(q.s), you: y ? y[1] : 0, mask: y ? y[2] : 0, intro: num(q.i), round: num(q.r) };
    }
    function read(d) {
      if (d.over) return end('L’hôte a fermé la partie.');
      if (!d.st || !Array.isArray(d.st.l)) return;
      if ((d.no || []).includes(mine())) return end('Cette partie est complète (8 joueurs).');
      const row = d.st.l.find(p => p[7] === mine());
      if (!row) { if (me) end('Tu as été absent trop longtemps. Rejoins à nouveau.'); return; }
      if (!me) { me = row[0]; clearTimeout(wait); say({ t: 'joined', me, token, code, lan: '' }); }
      const s = JSON.stringify(d.st), S = d.st;
      if (s !== st) {
        st = s; data = { t: 'state', code, phase: S.p, cfg: S.c, host: S.h, round: S.r,
          players: S.l.map(p => ({ id: num(p[0]), name: clean(p[1]), color: num(p[2]) & 7, score: num(p[3]), ai: !!p[4], on: !!p[5], alive: !!p[6], mini: num(p[8]) })) };
        say(data);
      }
      if (S.p === 'lobby') { rd = ''; } else if (d.rd) {
        const id = d.rd.r + ':' + d.rd.s;
        if (id !== rd && (S.p === 'final' || d.rd.r === S.r)) { const q = roundMsg(d.rd); if (q) { rd = id; roundNow = q; snapN = -1; say(q); } }
      }
      const ev = Array.isArray(d.ev) ? d.ev : [];
      if (seq < 0) seq = ev.length ? ev[ev.length - 1][0] : 0;
      const n = d.sn;
      if (n && num(n.n) !== snapN && rd) {
        snapN = num(n.n); let e = unpack(n.e); const dead = new Map(n.d || []);
        e.forEach(r => { if (dead.has(r[0])) r.push(dead.get(r[0])); });
        const y = roundNow.you && e.find(r => r[0] === roundNow.you), alive = data.players.find(p => p.id === me);
        if (roundNow.sight && y && alive && alive.alive && S.p === 'play' && !n.l) e = e.filter(r => Math.hypot(r[1] - y[1], r[2] - y[2]) < roundNow.sight || (roundNow.lights || []).some(l => Math.hypot(r[1] - l.x, r[2] - l.y) < l.r));
        // Loup sous une cape : caché aux joueurs encore en vie.
        e = e.filter(r => { const cape = r[4] >= 8; r[4] &= 7; return !cape || r[0] === roundNow.you || !alive || !alive.alive; });
        vis = new Set(e.map(r => r[0]));
        say({ t: 's', n: snapN, l: n.l ? 1 : 0, c: n.c || [], w: n.w || [], x: n.x || {}, e });
      }
      for (const [q, x, to] of ev) {
        if (q <= seq) continue; seq = q;
        if (to && to !== me || !x) continue;
        if (x.k === 'swap' && roundNow) roundNow.you = x.id;
        if (roundNow && x.id && x.k !== 'out' && x.k !== 'swap' && vis && !vis.has(x.id)) continue;
        say(x);
      }
    }
    let roundNow = null, myPeer = '';
    const mine = () => myPeer || (myPeer = ((g && g.peers().find(q => q.sameTab)) || {}).peer || '?');
    const api = {
      get(x) {
        if (x.t === 'leave') { this.stop(1); return say({ t: 'left' }); }
        if (!g) return;
        if (x.t === 'i') quiet(g.presence({ i: x.a === null ? -1 : ((Math.round(x.a / STEP) % 16) + 16) % 16 }));
        else if (x.t === 'name') quiet(g.presence({ r: clean(x.name) }));
        else if (x.t === 'b') quiet(g.presence({ b: ++b, bt: num(x.id) })); else if (x.t === 'm') quiet(g.presence({ m: ++z })); else if (x.t === 'say') quiet(g.presence({ c: [++said, Array.from(String(x.x)).slice(0, 60).join('')] }));
      },
      stop(bye) {
        if (over) return; over = true; clearTimeout(wait); clearInterval(watch);
        const q = g; g = null; if (q) { if (bye) quiet(q.presence({ bye: 1, i: -1 })); setTimeout(() => quiet(q.leave()), bye ? 400 : 0); }
      },
    };
    const watch = setInterval(() => { if (g && me) { away = g.peers().some(q => q.peer === peer) ? 0 : away + 1; if (away > 10) end('L’hôte n’est plus là, la partie est terminée.'); } }, 1000);
    (async () => {
      const main = await lobby; if (over) return;
      if (!main && P2P) return end('Ce navigateur ne permet pas de jouer à plusieurs. Essaie avec Safari ou Chrome à jour.');
      if (!main) return end('Pour rejoindre une partie, ouvre cette page avec ton compte Claude, sur invitation.');
      try { g = await main.join(roomName(code)); } catch (e) {
        if (P2P && e && e.code === 'peer-unavailable') return end('Aucune partie avec ce code. Vérifie les 4 lettres, ou demande à l’hôte de garder la page ouverte.');
        return end(P2P ? 'Impossible de joindre l’hôte. Mettez-vous sur le même Wi-Fi, puis réessaie.' : 'Impossible de rejoindre pour l’instant. Réessaie dans un moment.');
      }
      if (over) return quiet(g.leave());
      quiet(g.presence({ k: token, n: clean(m.name), i: -1, b: 0, m: 0 }));
      let seen = null;
      g.onPeers(c => {
        if (over || !g) return; if (c.left.some(q => q.sameTab)) myPeer = '';
        if (!peer) { const h = c.peers.find(q => q.presence.host === 1 && !q.sameTab); if (h) peer = h.peer; }
        const h = c.peers.find(q => q.peer === peer); if (h && h.presence !== seen) { seen = h.presence; try { read(seen); } catch (e) { console.error(e); } }
      }, () => end('La connexion avec la partie est coupée.'));
    })();
    return api;
  }

  window.makeSocket = () => {
    let side = null, closed = false; const box = [];
    const sock = {
      readyState: 0, onopen: null, onmessage: null, onclose: null,
      deliver(m) { if (closed) return; const s = JSON.stringify(m); queueMicrotask(() => { if (!closed && sock.onmessage) sock.onmessage({ data: s }); }); },
      send(s) {
        const m = JSON.parse(s);
        if (side) return side.get(m);
        if (m.t === 'create') { window.NET_DELAY = 85; side = host(sock, m.name); } else if (m.t === 'join') { window.NET_DELAY = 140; side = guest(sock, m); }
      },
      close() { if (closed) return; closed = true; sock.readyState = 3; if (side) side.stop(1); },
    };
    setTimeout(() => { if (!closed) { sock.readyState = 1; if (sock.onopen) sock.onopen(); } }, 0);
    return sock;
  };

  // Parties ouvertes par les autres personnes qui ont la page sous les yeux.
  window.watchGames = fn => lobby.then(r => {
    if (P2P) return fn([]);
    if (!r) return fn(null);
    r.onPeers(c => fn(c.peers.filter(q => !q.sameTab && q.presence.open && /^[A-Z]{4}$/.test(q.presence.open.c))
      .map(q => ({ code: q.presence.open.c, name: clean(q.presence.open.n), count: num(q.presence.open.p, 1), playing: !!q.presence.open.s })).slice(0, 8)), () => fn(null));
  });
})();
