'use strict';
// Parties complètes accélérées, sans réseau : vérifie les règles et la fin des manches.
const assert = require('assert');
const { Room, ST } = require('./game');
const { MAPS, W, H } = require('./maps');
const fake = () => ({ readyState: 1, bufferedAmount: 0, log: [], send(s) { this.log.push(JSON.parse(s)); } });
function room(map, n, ai) {
  const r = new Room('TEST'), ps = [];
  for (let i = 0; i < n; i++) ps.push(r.addPlayer({ name: 'J' + i, token: 't' + i, ws: fake() }));
  r.setCfg({ maps: [map], ai, target: 5 }); assert.equal(r.start(), null); return { r, ps };
}
const run = (r, s, f) => { for (let t = 0; t < s; t += 0.025) { if (f && f() === false) return; r.step(0.025); } };

for (const map of ['trefles', 'enclos', 'brouillard', 'sieste', 'meute']) {
  const { r, ps } = room(map, 2, 3); const why = {};
  run(r, 3000, () => { if (r.phase === 'final') return false; for (const e of r.ents) assert(e.x >= 39 && e.x <= W - 39 && e.y >= 100 && e.y <= H - 27, 'hors du champ'); });
  for (const m of ps[0].ws.log) if (m.t === 'end') why[m.why] = (why[m.why] || 0) + 1;
  assert.equal(r.phase, 'final', map + ' ne se termine pas');
  console.log('ok', map.padEnd(11), r.round, 'manches', JSON.stringify(why));
}
{ // Croquer un loup, puis un mouton
  const { r, ps } = room('trefles', 3, 0); run(r, 5.1); const [a, b, c] = ps;
  r.ents = r.ents.filter(e => e.p); Object.assign(a.ent, { x: 700, y: 250, h: 0 }); Object.assign(b.ent, { x: 760, y: 250 }); Object.assign(c.ent, { x: 300, y: 300 });
  r.bite(a); run(r, 0.4); assert(!b.alive && a.gain === 1 && r.phase === 'play');
  const pub = c.ws.log.find(m => m.k === 'out'); assert(!('by' in pub), 'le croqueur ne doit pas être annoncé');
  console.log('ok croquer');
}
{ // Aucune fuite d'identité pendant la manche, brouillard filtré
  const { r, ps } = room('brouillard', 2, 0); run(r, 5.2); ps[0].ws.log.length = 0; run(r, 5);
  for (const m of ps[0].ws.log) if (m.t === 's') { assert(m.e.length < r.ents.length); for (const e of m.e) assert.equal(e.length, 5); }
  console.log('ok brouillard et secret');
}
{ // Bouger pendant la sieste trahit, s'arrêter non
  const { r, ps } = room('sieste', 2, 0); run(r, 5.1); r.evT = 0; r.input(ps[0], 0); ps[0].ent.x = 200; ps[0].ent.y = 200; run(r, 1.4);
  assert.equal(r.status(ps[0].ent), ST.exposed); assert.equal(r.status(ps[1].ent), ST.nap); console.log('ok sieste');
}
{ // Trèfles
  const { r, ps } = room('trefles', 2, 0); run(r, 5.1);
  for (const z of MAPS.trefles.patches) { r.ents = r.ents.filter(e => e.p); ps[0].ent.x = z.x; ps[0].ent.y = z.y; ps[0].ent.v = 0; run(r, 1.8); }
  assert.equal(r.phase, 'reveal'); assert.equal(ps[0].score, 2); console.log('ok trèfles');
}
{ // Vrais loups : la charge élimine, l'esquive et l'arbre sauvent, la morsure fait fuir
  const setup = () => { const { r, ps } = room('meute', 3, 0); run(r, 5.1); r.ents = r.ents.filter(e => e.p); r.evT = 99;
    const [a, b, c] = ps.map(p => p.ent); Object.assign(a, { x: 300, y: 250, v: 0 }); Object.assign(b, { x: 700, y: 1000, v: 0 }); Object.assign(c, { x: 100, y: 1000, v: 0 });
    const w = { id: 1, x: 120, y: 250, h: 0, mode: 'aim', t: 0.95, age: 0, left: 1, target: a }; r.beasts = [w]; return { r, ps, w }; };
  let t = setup(); run(t.r, 2); assert(!t.ps[0].alive && t.ps[1].alive && t.r.phase === 'play', 'la charge doit éliminer');
  assert(t.ps[1].ws.log.some(m => m.k === 'out' && m.w === 1));
  t = setup(); t.r.input(t.ps[0], Math.PI / 2); run(t.r, 2); assert(t.ps[0].alive, 'esquive possible');
  t = setup(); Object.assign(t.ps[0].ent, { x: 720, y: 400 }); Object.assign(t.w, { x: 480, y: 400 }); run(t.r, 2.2); assert(t.ps[0].alive, 'abri derrière un arbre');
  t = setup(); Object.assign(t.ps[0].ent, { x: 200, h: Math.PI }); t.r.bite(t.ps[0]); run(t.r, 0.4); assert.equal(t.w.mode, 'leave'); run(t.r, 5); assert.equal(t.r.beasts.length, 0);
  console.log('ok vrais loups');
}
{ // Niveau de l'IA : réglable par valeurs connues seulement
  const r = new Room('T'); r.addPlayer({ name: 'a', token: 'a', ws: fake() }); assert.equal(r.cfg.lvl, 1);
  r.setCfg({ lvl: 2 }); assert.equal(r.cfg.lvl, 2); r.setCfg({ lvl: 7 }); r.setCfg({ lvl: '0' }); assert.equal(r.cfg.lvl, 2); console.log('ok niveau IA');
}
{ // Croc entre joueurs : cible choisie à l'écran, foule autour, cible qui s'éloigne, retard réseau
  const go = (dx, dy, move, crowd, lag) => {
    const { r, ps } = room('trefles', 3, 0); run(r, 5.1); const [a, b] = ps.map(p => p.ent), sheep = r.ents.filter(e => !e.p);
    r.ents = [...ps.map(p => p.ent), ...sheep.slice(0, crowd)]; Object.assign(a, { x: 300, y: 300, h: 0 }); Object.assign(b, { x: 300 + dx, y: 300 + dy, h: 0 }); Object.assign(ps[2].ent, { x: 100, y: 1000 });
    sheep.slice(0, crowd).forEach((e, i) => { e.x = 300 + Math.cos(i * 1.6 + 0.8) * 60; e.y = 300 + Math.sin(i * 1.6 + 0.8) * 60; e.b.t = 9; });
    if (move) r.input(ps[1], move === 1 ? 0 : Math.PI / 2); run(r, lag); r.bite(ps[0], b.id); run(r, 0.5); return !ps[1].alive;
  };
  assert(go(100, 0, 0, 0, 0)); assert(go(70, 40, 0, 4, 0), 'dans la foule'); assert(go(95, 0, 1, 0, 0.3), 'cible qui fuit'); assert(go(80, 0, 2, 4, 0.35), 'cible qui tourne');
  assert(!go(320, 0, 0, 0, 0), 'hors de portée'); console.log('ok croc entre joueurs');
}
{ // Tous les mondes : manche complète avec un loup muet, sans position invalide
  for (const k of Object.keys(MAPS)) { const { r } = room(k, 1, 3); run(r, 170, () => { if (r.phase === 'reveal') return false; for (const e of r.ents) assert(isFinite(e.x) && e.x >= 39 && e.x <= W - 39 && e.y >= 103 && e.y <= H - 27, k); }); assert.equal(r.phase, 'reveal', k); }
  console.log('ok', Object.keys(MAPS).length, 'mondes');
}
{ // Croquer un vrai mouton le tue : il disparaît, sans point et sans éliminer de joueur
  const { r, ps } = room('trefles', 2, 0); run(r, 5.1); const a = ps[0].ent, v = r.ents.find(e => !e.p), n = r.ents.length;
  Object.assign(ps[1].ent, { x: 700, y: 1000 }); r.ents = [a, ps[1].ent, v]; Object.assign(a, { x: 300, y: 300, h: 0 }); Object.assign(v, { x: 380, y: 300 }); v.b.t = 9;
  r.bite(ps[0], v.id); run(r, 0.6); assert(v.dead > 0, 'mouton mort'); assert.equal(ps[0].gain, 0); assert.equal(ps[0].mini, 1); assert(ps[0].ws.log.some(m => m.k === 'oops' && m.n === 1)); assert(ps[1].alive && r.phase === 'play' && n > 3);
  run(r, 4.2); assert(!r.ents.includes(v), 'mouton retiré du troupeau'); console.log('ok mouton croqué');
}
{ // Noms des mondes : courts, tous différents, chacun avec son symbole
  const L = Object.values(MAPS); assert.equal(new Set(L.map(m => m.name)).size, 35); assert.equal(new Set(L.map(m => m.icon)).size, 35); for (const m of L) assert(m.name.length <= 16 && m.icon, m.name); console.log('ok noms des mondes');
}
{ // Mini-points : le dixième mouton rapporte un point
  const { r, ps } = room('trefles', 2, 0); run(r, 5.1); ps[0].mini = 9; const v = r.ents.find(e => !e.p); r.strike(ps[0].ent, v); assert.equal(ps[0].mini, 0); assert.equal(ps[0].gain, 1); console.log('ok mini-points');
}
{ // Pouvoirs : ramassage, effets, secret
  const go = i => { const { r, ps } = room('trefles', 3, 0); run(r, 5.1); r.ents = ps.map(p => p.ent); ps.forEach((p, k) => Object.assign(p.ent, { x: 200 + k * 200, y: 800, h: 0 })); r.iT = 99; r.items = [{ x: 200, y: 800, i, t: 9 }]; ps.forEach(p => { p.ws.log.length = 0; }); run(r, 0.1); return { r, ps, a: ps[0], b: ps[1], c: ps[2] }; };
  const names = require('./maps').POWERS.map(p => p.k);
  for (const k of names) { const { r, a, b } = go(names.indexOf(k)); assert.equal(a.pw.k, k); assert.equal(r.items.length, 0); assert(a.ws.log.some(m => m.k === 'power')); assert(!b.ws.log.some(m => m.k === 'power'), 'le pouvoir reste secret'); assert(b.ws.log.some(m => m.k === 'took')); run(r, 13); assert.equal(a.pw, null, k + ' prend fin'); }
  { const { r, a } = go(0), x = a.ent.x; r.input(a, 0); run(r, 1); assert(a.ent.x - x > 130, 'turbo'); }
  { const { r, a } = go(1); run(r, 0.2); assert(a.ws.log.some(m => m.k === 'scent' && Math.abs(m.a) < 0.2), 'flair'); }
  { const { r, a, b } = go(2); Object.assign(b.ent, { x: 290, y: 800, h: Math.PI }); r.bite(b, a.ent.id); run(r, 0.5); assert(a.alive && b.ent.ko > 0 && !a.pw, 'bouclier'); run(r, 5); b.ent.cd = 0; r.bite(b, a.ent.id); run(r, 0.5); assert(!a.alive, 'bouclier à usage unique'); }
  { const { r, a, b } = go(3); Object.assign(b.ent, { x: 365, y: 800 }); r.bite(a, b.ent.id); run(r, 0.6); assert(!b.alive, 'grand croc'); }
  { const { r, a, b } = go(4); run(r, 0.2); const last = p => p.ws.log.filter(m => m.t === 's').pop().e.map(e => e[0]); assert(!last(b).includes(a.ent.id) && last(a).includes(a.ent.id), 'cape'); r.bite(a, 0); run(r, 0.2); assert(last(b).includes(a.ent.id), 'croquer retire la cape'); }
  { const { r } = room('trefles', 2, 0); r.phase = 'lobby'; r.setCfg({ pw: 0 }); r.start(); run(r, 40); assert.equal(r.items.length, 0); }
  console.log('ok pouvoirs');
}
{ // Corbeau : son cri fait fuir les moutons proches
  const { r, ps } = room('trefles', 3, 0); run(r, 5.1); const v = r.ents.find(e => !e.p); r.kill(ps[0].ent, null); Object.assign(v, { x: 400, y: 800 }); r.ents = [ps[1].ent, ps[2].ent, v]; Object.assign(ps[0].crow, { x: 350, y: 800 }); Object.assign(ps[1].ent, { x: 100, y: 200 }); Object.assign(ps[2].ent, { x: 300, y: 780 }); r.bite(ps[0], 0); const w = ps[2].ent.x; run(r, 0.7); assert(v.x > 440, 'le mouton fuit'); assert(Math.abs(ps[2].ent.x - w) < 5, 'un joueur choisit'); console.log('ok corbeau');
}
{ // Chat : nettoyé, limité, et sans texte libre pour un joueur éliminé pendant la manche
  const { r, ps } = room('trefles', 3, 0), got = p => p.ws.log.filter(m => m.t === 'chat').map(m => m.x); r.chat(ps[0], '  Salut\n\u200b les   loups ' + 'x'.repeat(90)); assert.equal(Array.from(got(ps[1])[0]).length, 60); assert(got(ps[1])[0].startsWith('Salut les loups'));
  r.chat(ps[0], '   '); for (let i = 0; i < 9; i++) r.chat(ps[0], 'spam ' + i); assert.equal(got(ps[1]).length, 3, 'limite de débit');
  run(r, 5.1); ps[1].alive = false; r.chat(ps[1], 'Le loup est en haut à gauche'); assert.equal(got(ps[2]).length, 3); r.chat(ps[1], '😂'); r.chat(ps[1], 'Miam !'); assert.deepEqual(got(ps[2]).slice(3), ['😂', 'Miam !']); console.log('ok chat');
}
{ // Échange de moutons : chacun garde son rôle, sur un autre mouton
  const { r, ps } = room('mirage', 2, 0); run(r, 5.1); const old = ps[0].ent; r.swapT = 0; run(r, 0.1); assert(ps[0].alive && ps[0].ent !== old && ps[0].ent.p === ps[0] && !old.p);
  assert(ps[0].ws.log.some(m => m.k === 'swap' && m.id === ps[0].ent.id)); console.log('ok échange');
}
{ // Départ d'un joueur : la manche se termine proprement
  const { r, ps } = room('enclos', 2, 0); run(r, 6); ps[1].ws = null; run(r, 21); assert.equal(r.players.size, 1); assert.equal(r.phase, 'reveal');
  run(r, 9); assert.equal(r.phase, 'lobby'); console.log('ok départ');
}
