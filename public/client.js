'use strict';
const $ = s => document.querySelector(s);
const el = (tag, txt, cls) => { const n = document.createElement(tag); if (txt !== undefined) n.textContent = txt; if (cls) n.className = cls; return n; };
const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };
const stage = $('#stage'), cv = $('#cv'), g = cv.getContext('2d'), hud = $('#hud'), menu = $('#menu');

const WEB = !!window.makeSocket;
let ws = null, retry = 0, wantIn = null;
let me = 0, code = '', lan = '', S = null, round = null, you = 0, mask = 0;
let snaps = [], offset = null, ents = new Map(), crows = new Map(), lightning = 0, fx = [];
let beasts = new Map(), howl = null, dyn = {}, pow = null, nose = null, aim = 0, rainEnd = 0, danceOn = false, late = false, shake = 0, youAt = 0, reveal = null, call = null, cdUntil = 0, introEnd = 0, fogR = 0, dirty = true, sending = null;
const inGame = () => S && S.phase !== 'lobby';
const P = id => S && S.players.find(p => p.id === id);
const mine = () => P(me);

// ---------- Réseau ----------
function connect(first) {
  wantIn = first || wantIn;
  // makeSocket existe seulement dans la version « page Claude » (site/room-net.js).
  const s = WEB ? makeSocket() : new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws = s;
  s.onopen = () => { retry = 0; if (wantIn) s.send(JSON.stringify(wantIn)); };
  s.onmessage = e => { if (ws === s) on(JSON.parse(e.data)); };
  s.onclose = e => {
    if (ws !== s) return;
    ws = null;
    if (e.code === 4000) { reset(); return err('Cette partie a été ouverte dans un autre onglet.'); }
    if (!me && !wantIn) return;
    $('#net').hidden = false;
    setTimeout(() => { if (!ws) connect(); }, Math.min(3000, 400 * 2 ** retry++));
  };
}
const tx = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
function reset() {
  me = 0; code = ''; S = null; round = null; snaps = []; wantIn = null; reveal = null; ents.clear(); crows.clear();
  store('beeluff', null); if (ws) { const w = ws; ws = null; w.close(); }
  $('#net').hidden = true; chatOpen(false); $('#log').replaceChildren(); $('#feed').replaceChildren(); paint();
}
function err(t) { $('#err').textContent = t; }
// Partie quittée : l'adresse n'y ramène plus, et on peut en créer une autre.
function forget() { try { history.replaceState(null, '', location.pathname); } catch {} $('#create').hidden = false; $('#code').value = ''; }

function on(m) {
  if (m.t === 'joined') {
    me = m.me; code = m.code; lan = m.lan; snaps = []; offset = null; sending = null;
    wantIn = { t: 'join', code, token: m.token, back: 1 };
    store('beeluff', m.local ? null : JSON.stringify(wantIn)); $('#net').hidden = true; err('');
    if (!WEB) history.replaceState(null, '', '?r=' + code);
    paint();
  } else if (m.t === 'state') { const was = S && S.phase; S = m; if (m.phase === 'lobby') { round = null; reveal = null; } if (m.phase === 'play' && was === 'intro') $('#card').classList.remove('show'); paint(); }
  else if (m.t === 'round') startRound(m);
  else if (m.t === 's') snap(m);
  else if (m.t === 'ev') event(m);
  else if (m.t === 'end') endRound(m);
  else if (m.t === 'final') finale();
  else if (m.t === 'chat') heard(m);
  else if (m.t === 'nochat') { if (inGame()) toast(m.m, 2.5); else err(m.m); }
  else if (m.t === 'err') { if (m.gone) reset(); else if (!me) { wantIn = null; if (ws) { const w = ws; ws = null; w.close(); } } err(m.m); }
  else if (m.t === 'warn') { err(m.m); if (inGame()) toast(m.m, 4); }
  else if (m.t === 'left') { forget(); reset(); }
}

// L'écran reste allumé pendant la partie : si le téléphone de l'hôte s'endort, tout le monde est coupé.
let lock = null;
async function awake() { if (!S || lock || document.hidden || !navigator.wakeLock) return; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch {} }
document.addEventListener('visibilitychange', awake); addEventListener('pointerdown', awake);

function startRound(m) {
  round = m; you = m.you; mask = m.mask; snaps = []; offset = null; ents.clear(); crows.clear(); fx = [];
  beasts.clear(); howl = null; dyn = {}; pow = null; aim = 0; rainEnd = 0; danceOn = false; late = false; shake = 0; youAt = 0; Snd.theme(m.pack); reveal = null; call = null; lightning = 0; cdUntil = 0; fogR = m.sight; dirty = true;
  $('#result').classList.remove('show'); $('#toast').classList.remove('show'); $('#banner').classList.remove('show');
  introEnd = m.intro ? performance.now() + m.intro * 1000 : 0;
  const c = $('#card'); c.classList.toggle('show', !!m.intro);
  c.children[0].textContent = m.icon + ' ' + m.name; c.children[1].textContent = m.rule;
  if (!m.intro && !you) toast('Tu entres en jeu à la prochaine manche', 4);
  release(); paint();
}

function snap(m) {
  const now = performance.now(), o = now - m.n;
  offset = offset === null || o < offset ? o : offset + (o - offset) * 0.02;
  m.m = new Map(m.e.map(r => [r[0], r]));
  snaps.push(m); if (snaps.length > 12) snaps.shift();
  if (m.l && !lightning) lightning = 1; if (!m.l) lightning = 0;
}

function event(m) {
  const e = m.id && ents.get(m.id);
  switch (m.k) {
    case 'baa': Snd.baa(); if (e) fx.push({ k: 'baa', e, t: 0, d: 0.9 }); break;
    case 'bite': Snd.bite(); if (e) fx.push({ k: 'word', s: 'Croc !', c: '#ff8a7a', x: e.x, y: e.y - 62, t: 0, d: 0.6 }); break;
    case 'bonk': Snd.bonk(); if (e) fx.push({ k: 'word', s: 'Boïng', c: '#fff', x: e.x, y: e.y - 50, t: 0, d: 0.8 }); if (e) fx.push({ k: 'puff', x: e.x, y: e.y, t: 0, d: 0.45 }); break;
    case 'got': Snd.got(); buzz([40, 40, 90]); shake = 0.35; banner('Et voilà, croqué !', P(m.p) ? P(m.p).name + ' : +1 point' : '+1 point'); break;
    case 'eaten': Snd.eaten(); if (e) { fx.push({ k: 'word', s: 'Miam', c: '#fff', x: e.x, y: e.y - 50, t: 0, d: 0.9 }); fx.push({ k: 'wool', x: e.x, y: e.y, t: 0, d: 0.8 }); } break;
    case 'oops': {
      buzz(30); const p = mine(), q = ents.get(you), M = LEVELS.mini; if (p) p.mini = m.n; counts(); const c = $('#minis'); c.classList.remove('up'); void c.offsetWidth; c.classList.add('up');
      if (q) fx.push({ k: 'word', s: m.up ? '+1 point' : '+1 mini', c: '#ffd23f', x: q.x, y: q.y - 74, t: 0, d: 1.1 });
      if (m.up) { Snd.goldgot(); toast(M + ' moutons croqués : +1 point !', 2.4, '#1fa35c'); } else toast('Vrai mouton : mini-point ' + m.n + ' sur ' + M, 1.6); break;
    }
    case 'item': Snd.item(); break;
    case 'took': Snd.pop(); fx.push({ k: 'puff', x: m.x, y: m.y, t: 0, d: 0.4 }); break;
    case 'power': { const w = LEVELS.powers[m.i]; if (!w) break; pow = { ...w, s: m.s, end: performance.now() + m.s * 1000 }; nose = null; if (w.k === 'croc') cdUntil = 0; Snd.power(); buzz([30, 30, 60]); toast(w.i + ' ' + w.n + ' : ' + w.d, 3, '#a04fd6'); powerBox(); break; }
    case 'pwend': pow = null; nose = null; Snd.fade(); powerBox(); break;
    case 'scent': nose = m.a; break;
    case 'clang': Snd.clang(); if (e) fx.push({ k: 'word', s: 'Bling !', c: '#9fe0ff', x: e.x, y: e.y - 60, t: 0, d: 1 }); if (m.id === you) toast('Ton bouclier t’a sauvé !', 2, '#2f7de1'); break;
    case 'blocked': buzz([60, 30, 60]); toast('Bouclier ! Tu es assommé', 2); break;
    case 'miss': Snd.miss(); { const q = ents.get(you); if (q) fx.push({ k: 'word', s: 'Raté', c: '#ffd23f', x: q.x, y: q.y - 60, t: 0, d: 0.9 }); } break;
    case 'swap': you = m.id; youAt = performance.now(); aim = 0; buzz([30, 30, 30]); toast('Mirage ! Tu as changé de mouton', 2.4); break;
    case 'mirage': Snd.mirage(); for (const q of ents.values()) if (q.live) fx.push({ k: 'puff', x: q.x, y: q.y, t: 0, d: 0.5 }); break;
    case 'wind': if (m.tilt) Snd.creak(); else { Snd.wind(); toast('Rafale vers la ' + (m.d > 0 ? 'droite' : 'gauche') + ' !', 1.8); } break;
    case 'rain': rainEnd = performance.now() + m.s * 1000; Snd.thunder(); Snd.rain(); buzz(40); toast(round.pack === 'hiver' ? 'La tempête arrive, tous à l’abri !' : 'Orage ! Tous sous un parasol !', m.s, '#2f7de1'); break;
    case 'dance': danceOn = true; Snd.dance(); toast('La ronde ! Tourne avec les autres', m.s, '#a04fd6'); break;
    case 'danced': danceOn = false; $('#toast').classList.remove('show'); break;
    case 'splat': Snd.splat(); fx.push({ k: 'puff', x: m.x, y: m.y, t: 0, d: 0.5 }); break;
    case 'bark': Snd.bark(); buzz(40); toast('Le chien a flairé un loup !', 2); break;
    case 'gold': Snd.gold(); toast('Un trèfle d’or a poussé !', 2); break;
    case 'goldgot': Snd.goldgot(); buzz(60); toast('Trèfle d’or : +1 !', 2, '#1fa35c'); break;
    case 'goldgone': if (!$('#toast').textContent.includes('+1')) toast('Quelqu’un a mangé le trèfle d’or', 2); break;
    case 'pop': Snd.pop(); break;
    case 'out': {
      Snd.out(); if (e) fx.push({ k: 'wool', x: e.x, y: e.y, t: 0, d: 0.8 });
      if (m.p === me) { you = 0; mask = 0; pow = null; release(); buzz([80, 60, 160]); toast((m.w ? 'Un vrai loup t’a eu !' : 'Croqué !') + ' Tu es un corbeau : va effrayer les moutons', 4.5); paint(); }
      else if (P(m.p)) toast((m.w ? 'La meute a eu ' : 'Loup démasqué : ') + P(m.p).name, 2.6);
      break;
    }
    case 'betray': Snd.betray(); if (m.id === you) { buzz(200); toast('Tu es trahi !', 2); } break;
    case 'clover': mask = m.mask; Snd.clover(); buzz(25); clovers(); break;
    case 'almost': Snd.bell(); toast('Un loup n’a plus qu’un trèfle à brouter', 3.5); break;
    case 'gate': late = true; Snd.bell(); toast('Le troupeau rentre à la bergerie', 3.5); break;
    case 'call': call = { z: m.z, end: performance.now() + m.s * 1000, s: m.s }; Snd.bell(); buzz(40); toast('Tous à l’enclos ' + round.zones[m.z].n + ' !', m.s, Draw.ZONES[m.z]); break;
    case 'called': call = null; rainEnd = 0; $('#toast').classList.remove('show'); break;
    case 'nap': Snd.whistle(); buzz(90); toast('Sieste ! Plus personne ne bouge', 2.6); break;
    case 'wake': Snd.wakeup(); toast('Debout !', 1.2); break;
    case 'flash': Snd.thunder(); break;
    case 'howl': howl = { at: m.at, end: performance.now() + m.s * 1000 }; Snd.howl(); buzz([60, 60, 60]); toast(m.at.length > 1 ? 'Deux vrais loups arrivent !' : 'Un vrai loup arrive !', m.s); break;
    case 'growl': Snd.growl(); buzz(50); break;
    case 'crash': Snd.crash(); shake = 0.25; fx.push({ k: 'puff', x: m.x, y: m.y, t: 0, d: 0.6 }); break;
    case 'brave': Snd.got(); toast('Un faux mouton a fait fuir un loup !', 3); break;
    case 'caw': Snd.caw(); fx.push({ k: 'caw', p: m.p, t: 0, d: 0.8 }); break;
  }
}
const buzz = p => { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); };
let toastT = 0;
function toast(t, s, col) {
  const n = $('#toast'); n.textContent = t; n.style.background = col || ''; n.style.color = col === '#ffd23f' ? '#2b1b3d' : '';
  if (col) { const b = el('i'); n.append(b); b.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: s * 1000, fill: 'forwards' }); }
  n.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => n.classList.remove('show'), s * 1000);
}

// Grand message au centre du champ, sans bloquer les touchers.
let banT = 0;
function banner(t, sub) { const b = $('#banner'); b.replaceChildren(el('b', t), el('span', sub)); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); clearTimeout(banT); banT = setTimeout(() => b.classList.remove('show'), 2300); }

let resT = 0;
function endRound(m) {
  reveal = new Map(m.reveal); call = null; you = 0; dyn = {}; pow = null; powerBox(); danceOn = false; rainEnd = 0; release(); if (m.winner === me) Snd.win(); else Snd.lose();
  const w = P(m.winner);
  const title = w ? (w.id === me ? 'Tu gagnes la manche !' : 'Manche gagnée par ' + w.name) : 'Temps écoulé, personne ne gagne';
  toast(title, 3); const r = round;
  clearTimeout(resT);
  resT = setTimeout(() => { if (round === r && S.phase === 'reveal') board(title, m.gains, w && m.why === 'clover' ? 'Tous les trèfles ont été broutés.' : ''); }, 2800);
  paint();
}
// ---------- Chat ----------
// Les messages portent le pseudo du joueur, jamais la place de son mouton.
function heard(m) {
  const p = P(m.p); if (!p || typeof m.x !== 'string') return;
  const line = () => { const d = el('div', undefined, 'msg' + (LEVELS.smileys.includes(m.x) ? ' emo' : '')), n = el('b', p.name); n.style.color = COLORS[p.color]; if (inGame()) n.style.filter = 'brightness(1.5)'; d.append(n, el('span', m.x)); return d; };
  const log = $('#log'); log.append(line()); while (log.childElementCount > 6) log.firstChild.remove();
  if (inGame()) { const f = $('#feed'), d = line(); f.append(d); while (f.childElementCount > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 5000); }
  if (m.p !== me) Snd.chat();
}
function chatOpen(on) { const c = $('#chat'); if (on && !S) return; c.hidden = !on; if (on) release(); else { $('#ctext').blur(); c.classList.remove('up'); } }
function say(x) { x = x.trim(); if (x) { tx({ t: 'say', x }); Snd.wake(); } chatOpen(false); }
for (const [id, list] of [['#smileys', LEVELS.smileys], ['#phrases', LEVELS.phrases]]) for (const x of list) { const b = el('button', x); b.type = 'button'; b.onclick = () => say(x); $(id).append(b); }
$('#talk').onclick = $('#ltalk').onclick = () => { err(''); chatOpen($('#chat').hidden); };
$('#cclose').onclick = () => chatOpen(false);
$('#cform').onsubmit = e => { e.preventDefault(); const i = $('#ctext'); say(i.value); i.value = ''; };
// Clavier du téléphone : le panneau monte en haut de l'écran, il n'est jamais caché dessous.
$('#ctext').onfocus = () => $('#chat').classList.add('up');

function board(title, gains, note) {
  const b = $('#result'); b.replaceChildren(el('h2', title)); if (round) b.append(el('p', round.icon + ' ' + round.name, 'where'));
  const list = el('div', undefined, 'cols' + (S.players.length > 4 ? ' two' : ''));
  for (const p of [...S.players].sort((x, y) => y.score - x.score)) {
    const r = el('div', undefined, 'who'), i = el('i'); i.style.background = COLORS[p.color];
    r.append(i, el('span', p.name)); if (gains && gains[p.id]) r.append(el('em', '+' + gains[p.id])); if (p.mini) r.append(el('small', '🐑 ' + p.mini + '/' + LEVELS.mini)); r.append(el('b', p.score)); list.append(r);
  }
  b.append(list); if (note) b.append(el('p', note)); b.classList.add('show'); return b;
}
function finale() {
  clearTimeout(resT); const top = [...S.players].sort((a, b) => b.score - a.score)[0]; Snd.win();
  const b = board(top.id === me ? 'Tu remportes la partie !' : top.name + ' remporte la partie !');
  if (S.host === me) {
    const again = el('button', 'Rejouer', 'big'); again.onclick = () => tx({ t: 'start' });
    const lob = el('button', 'Retour au salon', 'link'); lob.onclick = () => tx({ t: 'lobby' }); b.append(again, lob);
  } else b.append(el('p', 'L’hôte peut relancer une partie.'));
}

// ---------- Interface ----------
function paint() {
  Snd.theme(inGame() && round ? round.pack : 'menu');
  const game = !!inGame(), lob = !!S && !game;
  menu.hidden = game; hud.hidden = !game; stage.classList.toggle('play', game);
  $('#home').hidden = $('#news').hidden = !!S; $('#lobby').hidden = !lob; if (!lob) renaming(false);
  if (lob) lobby();
  if (game) {
    const w = $('#wolves'); w.replaceChildren(); w.classList.toggle('many', S.players.length > 6);
    for (const p of S.players) { const b = el('b', p.name[0].toUpperCase(), p.alive ? '' : 'out'); b.style.background = COLORS[p.color]; b.title = p.name; w.append(b); }
    const alive = !!you;
    const bt = $('#bite'), want = alive ? 'Croquer' : 'Effrayer';
    if (bt.dataset.w !== want) { bt.dataset.w = want; bt.innerHTML = (alive ? '<svg viewBox="0 0 40 26" aria-hidden="true"><path d="M3 2h34v5l-5 7-5-7-7 7-7-7-5 7-5-7zM3 25h34v-3l-7-6-6 6-4-5-4 5-6-6-7 6z" fill="#fff"/></svg>' : '<svg viewBox="0 0 40 26" aria-hidden="true"><path d="M2 5c7-2 12 0 15 5 1-5 6-7 10-4l6 2-5 2c0 4-2 6-4 8 5 0 9-2 13-6-1 8-8 13-16 13-6 0-9-3-10-8C8 16 4 11 2 5z" fill="#fff"/></svg>') + '<span></span>'; bt.lastChild.textContent = want; }
    $('#baa').hidden = !alive; clovers(); powerBox();
    if (S.phase === 'final' && !$('#result').querySelector('.big,p')) finale();
  }
  layout();
}
function counts() { const p = mine(), c = $('#minis'); c.hidden = !p; if (p) { c.textContent = '🐑 ' + (p.mini || 0) + '/' + LEVELS.mini; c.title = 'Mini-points'; } }
// Pouvoir en cours, avec le temps qui reste.
function powerBox() {
  const b = $('#power'); b.hidden = !pow || !you; if (b.hidden) return;
  b.children[0].textContent = pow.i; b.children[1].textContent = pow.n; b.children[2].getAnimations().forEach(a => a.cancel());
  const left = Math.max(1, pow.end - performance.now()); b.children[2].animate([{ transform: `scaleX(${left / pow.s / 1000})` }, { transform: 'scaleX(0)' }], { duration: left, fill: 'forwards' });
}
function clovers() {
  counts();
  const c = $('#clovers'), n = round && round.patches.length; c.hidden = !n || !you;
  if (n) c.textContent = '🍀 ' + round.patches.filter((_, i) => mask & (1 << i)).length + '/' + n;
}
let qrDone = '';
function webQR(link) {
  if (qrDone === link) return; qrDone = link;
  try { const q = qrcode(0, 'M'); q.addData(link); q.make(); $('#qr').src = q.createDataURL(6, 6); $('#qr').hidden = !window.SITE_URL; } catch { $('#qr').hidden = true; }
}
// Parties ouvertes par ceux qui ont la même page sous les yeux (version « page Claude »).
function openGames(list) {
  const box = $('#open'); if (!box) return; box.replaceChildren();
  if (list === null) return box.append(el('p', 'Pour jouer à plusieurs, ouvre cette page avec ton compte Claude, sur invitation. Seul, tu peux affronter des loups automatiques.', 'note'));
  for (const o of list) {
    const b = el('button', undefined, 'game'); b.append(el('span', 'Partie de ' + o.name), el('small', o.playing ? 'en cours, ' + o.count + ' loups' : o.count + (o.count > 1 ? ' loups' : ' loup')), el('b', 'Rejoindre'));
    b.onclick = () => enter({ t: 'join', code: o.code }); box.append(b);
  }
}
function lobby() {
  if (!code) return;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const link = WEB ? window.SITE_URL + '#' + code : (local ? lan : location.origin) + '/?r=' + code;
  if (WEB) webQR(link);
  else { const q = '/qr.svg?u=' + encodeURIComponent(link); if ($('#qr').getAttribute('src') !== q) $('#qr').src = q; }
  $('#link').value = link; $('#send').hidden = !navigator.share;
  $('#lcode').textContent = code; $('#url').textContent = window.PAGES ? 'Scanne, ou ouvre ' + window.SITE_URL.replace(/^https?:\/\/|\/$/g, '') + ' et tape le code.' : WEB ? 'Les autres ouvrent cette page et touchent « Rejoindre ».' : 'Scanne, ou ouvre ' + link.replace(/^https?:\/\//, '').replace(/\/\?r=.*/, '');
  $('#plist').replaceChildren(...S.players.map(p => {
    const li = el('li', undefined, p.on ? '' : 'off'), i = el('i'); i.style.background = COLORS[p.color]; li.append(i, el('span', p.name));
    const tag = p.ai ? 'auto' : p.id === me ? 'toi' : p.id === S.host ? 'hôte' : ''; if (tag) li.append(el('small', tag)); return li;
  }));
  const host = S.host === me; $('#cfg').classList.toggle('ro', !host);
  worlds(host);
  document.querySelectorAll('#cfg .seg').forEach(d => d.querySelectorAll('button').forEach(b => {
    const v = S.cfg[d.dataset.k], on = Array.isArray(v) ? v.includes(b.dataset.v) : String(v) === b.dataset.v;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = !host;
  }));
  $('#start').hidden = !host; $('#start').disabled = S.players.length < 2;
  $('#wait').textContent = !host ? 'L’hôte lance la partie quand tout le monde est là.' : S.players.length < 2 ? 'Il faut au moins 2 loups : invite quelqu’un ou ajoute un loup automatique.' : '';
}
// Choix des mondes : par univers, un par un, ou au hasard.
const world = new Map(LEVELS.list.map(l => [l.k, l]));
function worlds(host) {
  const box = $('#worlds');
  if (!box.firstChild) for (const p in LEVELS.packs) {
    const d = el('div', undefined, 'pack'), h = el('button', LEVELS.packs[p], 'head'), l = el('div', undefined, 'list'); h.type = 'button'; h.dataset.pack = p;
    for (const w of LEVELS.list.filter(w => w.p === p)) { const b = el('button', w.i + ' ' + w.n); b.type = 'button'; b.dataset.w = w.k; l.append(b); } d.append(h, l); box.append(d);
  }
  const on = new Set(S.cfg.maps); $('#wcount').textContent = on.size + ' sur ' + world.size;
  box.querySelectorAll('[data-w]').forEach(b => { b.classList.toggle('on', on.has(b.dataset.w)); b.setAttribute('aria-pressed', on.has(b.dataset.w)); b.disabled = !host; });
  box.querySelectorAll('[data-pack]').forEach(b => { const q = LEVELS.list.filter(w => w.p === b.dataset.pack), n = q.filter(w => on.has(w.k)).length; b.classList.toggle('on', n === q.length); b.classList.toggle('some', n > 0 && n < q.length); b.disabled = !host; });
  document.querySelectorAll('#quick button').forEach(b => { b.disabled = !host; });
}
const setMaps = maps => { if (maps.length) tx({ t: 'cfg', cfg: { maps } }); };
$('#worlds').onclick = e => {
  const b = e.target.closest('button'); if (!b || !S) return; const on = new Set(S.cfg.maps), k = b.dataset.w; Snd.tap();
  if (k) on.has(k) ? on.delete(k) : on.add(k);
  else { const q = LEVELS.list.filter(w => w.p === b.dataset.pack).map(w => w.k), full = q.every(x => on.has(x)); q.forEach(x => full ? on.delete(x) : on.add(x)); }
  setMaps([...on]);
};
$('#quick').onclick = e => {
  const q = e.target.dataset.q; if (!q) return; const all = [...world.keys()]; Snd.tap();
  setMaps(q === 'all' ? all : all.map(k => [Math.random(), k]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(x => x[1]));
};
$('#cfg').onclick = e => {
  const b = e.target.closest('.seg button'); if (!b || !S) return; const k = b.parentNode.dataset.k, v = +b.dataset.v; Snd.tap();
  tx({ t: 'cfg', cfg: { [k]: v } });
};
function enter(msg) {
  const name = $('#name').value.trim(); Snd.wake();
  if (!name) { err('Écris ton pseudo pour que les autres te reconnaissent.'); return $('#name').focus(); }
  try { localStorage.setItem('beeluff-name', name); } catch {}
  err(''); if (ws) { const w = ws; ws = null; w.close(); } connect({ ...msg, name });
}
$('#create').onclick = () => enter({ t: 'create' });
$('#join').onclick = () => { const c = $('#code').value.trim().toUpperCase(); if (c.length !== 4) return err('Le code de la partie fait 4 lettres.'); enter({ t: 'join', code: c }); };
$('#code').onkeydown = e => { if (e.key === 'Enter') $('#join').click(); };
$('#start').onclick = () => { Snd.wake(); tx({ t: 'start' }); };
// Copie du lien, même là où le navigateur refuse le presse-papiers (adresse Wi-Fi en http, page intégrée).
let copyT = 0;
$('#link').onfocus = e => e.target.select();
$('#copy').onclick = async () => {
  const i = $('#link'), b = $('#copy'); let ok = false; i.focus(); i.setSelectionRange(0, i.value.length);
  try { await navigator.clipboard.writeText(i.value); ok = true; } catch { try { ok = document.execCommand('copy'); } catch {} }
  b.textContent = ok ? 'Copié !' : 'Copie-le'; if (ok) i.blur(); clearTimeout(copyT); copyT = setTimeout(() => { b.textContent = 'Copier'; }, 2000);
};
$('#send').onclick = () => navigator.share({ title: 'Bêêluff', text: 'Rejoins ma partie de Bêêluff !', url: $('#link').value }).catch(() => {});
function renaming(open) {
  $('#rename').hidden = !open; $('#edit').hidden = open;
  if (open) { $('#newname').value = mine() ? mine().name : ''; $('#newname').focus(); $('#newname').select(); }
}
$('#edit').onclick = () => renaming(true);
$('#rename').onsubmit = e => {
  e.preventDefault(); const name = $('#newname').value.trim();
  if (!name) return err('Écris un pseudo avant de valider.');
  err(''); tx({ t: 'name', name }); $('#name').value = name; $('#newname').blur();
  try { localStorage.setItem('beeluff-name', name); } catch {}
  renaming(false);
};
$('#leave').onclick = () => tx({ t: 'leave' });
$('#snd').onclick = () => { const m = Snd.cycle(), b = $('#snd'), t = ['Son et musique', 'Musique coupée', 'Son coupé'][m]; b.dataset.m = m; b.setAttribute('aria-label', t); b.classList.toggle('off', m === 2); toast(t, 1.4); };
let quitT = 0;
$('#quit').onclick = () => {
  const b = $('#quit'); clearTimeout(quitT); if (b.classList.contains('sure')) { b.classList.remove('sure'); return tx({ t: 'leave' }); }
  b.classList.add('sure'); toast('Touche encore pour quitter la partie', 2.5, '#e8433f'); quitT = setTimeout(() => b.classList.remove('sure'), 2500);
};

// ---------- Mise en page ----------
let SW = 0, SH = 0, dpr = 1, view = { s: 1, x: 0, y: 0 }, bg = null, joyR = 60, joyHome = { x: 0, y: 0 };
const safe = side => parseFloat(getComputedStyle($('#safe'))['padding' + side]) || 0;
function layout() {
  const w = innerWidth, h = innerHeight, nd = Math.min(2, devicePixelRatio || 1);
  // Clavier ouvert : la fenêtre rétrécit, mais le champ de jeu ne doit pas bouger.
  if (SW === w && h < SH && document.activeElement === $('#ctext')) return;
  if (w !== SW || h !== SH || nd !== dpr) {
    SW = w; SH = h; dpr = nd; dirty = true;
    stage.style.width = SW + 'px'; stage.style.height = SH + 'px';
    cv.width = Math.round(SW * dpr); cv.height = Math.round(SH * dpr);
  }
  if (!round) return;
  const port = SH > SW, top = safe('Top'), bottom = SH - safe('Bottom');
  stage.classList.toggle('port', port);
  const at = (n, x, y, d) => { n.style.left = x + 'px'; n.style.top = y + 'px'; n.style.width = n.style.height = d + 'px'; };
  const old = view; let jx, bx, ay, by, biteD, baaD;
  if (port) {
    // Vertical : loups et réglages en haut, champ au milieu, commandes en bas.
    const y0 = top + 42, strip = Math.max(144, Math.min(230, SH * 0.23));
    const s = Math.min(SW / round.W, (bottom - y0 - strip) / round.H), free = bottom - y0 - round.H * s;
    view = { s, x: (SW - round.W * s) / 2, y: y0 };
    const room = Math.min(free, 260); joyR = Math.min(72, room / 2 - 16);
    ay = bottom - room / 2 + 4; jx = Math.max(joyR + 14, SW * 0.22); biteD = Math.min(124, room - 34); bx = SW - Math.max(biteD / 2 + 14, SW * 0.19);
    baaD = Math.min(76, biteD * 0.62); by = ay + (biteD - baaD) / 2; const mx = (jx + joyR + bx - biteD / 2) / 2; at($('#baa'), mx, by, baaD);
    // Bulle du chat : au-dessus de « Bêê », dans la place libre entre le champ et le bouton.
    const y1 = y0 + (round.H + 22) * s, free2 = by - baaD / 2 - y1; const td = Math.max(36, Math.min(56, free2 - 8)); at($('#talk'), mx, by - baaD / 2 - 5 - td / 2, td); $('#feed').style.top = y1 - 26 + 'px';
  } else {
    // Écran large (ordinateur, tablette) : commandes de chaque côté du champ.
    const s = Math.min(bottom - top - 8, SH) / (round.H + 34), side = (SW - round.W * s) / 2;
    view = { s, x: side, y: top + 2 };
    joyR = Math.max(34, Math.min(76, side / 2 - 12)); jx = side / 2; bx = SW - side / 2; biteD = Math.min(130, joyR * 1.75); baaD = biteD * 0.62;
    ay = bottom - joyR - 26; at($('#baa'), bx, ay - biteD / 2 - baaD / 2 - 14, baaD);
    at($('#talk'), jx, ay - joyR - 40, 44); $('#feed').style.top = SH - 12 + 'px';
  }
  // Champ étroit : les compteurs se rangent en colonne dans la marge, à côté du champ.
  stage.classList.toggle('slim', port && view.x > 66);
  if (old.s !== view.s || old.x !== view.x || old.y !== view.y) dirty = true;
  joyHome = { x: jx, y: ay };
  if (joy.id === null) at($('#joy'), jx, ay, joyR * 2);
  at($('#bite'), bx, ay, biteD);
}
addEventListener('resize', () => { layout(); setTimeout(layout, 300); });

// ---------- Commandes ----------
const joy = { id: null, x: 0, y: 0 }, keys = new Set();
const pt = e => ({ x: e.clientX, y: e.clientY });
function steer(a) { const q = a === null ? null : Math.round(a / (Math.PI / 8)) * (Math.PI / 8); if (q !== sending) { sending = q; tx({ t: 'i', a: q }); } }
function release() { joy.id = null; keys.clear(); steer(null); const j = $('#joy'); j.firstChild.style.transform = ''; j.style.left = joyHome.x + 'px'; j.style.top = joyHome.y + 'px'; }
cv.addEventListener('pointerdown', e => {
  if (!inGame()) return; Snd.wake(); full(e); const p = pt(e); if (p.x > SW * 0.55 || joy.id !== null) return;
  e.preventDefault(); joy.id = e.pointerId; joy.x = p.x; joy.y = p.y; try { cv.setPointerCapture(e.pointerId); } catch {}
  $('#joy').style.left = p.x + 'px'; $('#joy').style.top = p.y + 'px';
});
addEventListener('pointermove', e => {
  if (e.pointerId !== joy.id) return; const p = pt(e), dx = p.x - joy.x, dy = p.y - joy.y, d = Math.hypot(dx, dy), k = Math.min(1, joyR * 0.6 / (d || 1));
  $('#joy').firstChild.style.transform = `translate(calc(-50% + ${dx * k}px),calc(-50% + ${dy * k}px))`;
  steer(d < 11 ? null : Math.atan2(dy, dx));
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === joy.id) release(); });
function full(e) { if (e.pointerType === 'touch' && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }
const biteCd = () => !you ? 3000 : pow && pow.k === 'croc' ? 900 : (round && round.cd || 2.4) * 1000;
function bite() { if (performance.now() < cdUntil || S.phase !== 'play') return; cdUntil = performance.now() + biteCd(); tx({ t: 'b', id: you ? aim : 0 }); }
// Cible du croc : le mouton à portée, de préférence dans la direction du joystick. On garde la même tant qu'elle reste valable.
function pickAim(my) {
  if (!my || S.phase !== 'play' || my.st === 3) return 0;
  const dir = sending === null ? my.h : sending; let best = 0, score = 1e9;
  for (const e of ents.values()) {
    if (e === my || !e.live || e.st === 3 || e.st === 4) continue;
    const dx = e.x - my.x, dy = e.y - my.y, d = Math.hypot(dx, dy), off = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - dir), Math.cos(Math.atan2(dy, dx) - dir)));
    if (d > (pow && pow.k === 'croc' ? 175 : 118) || (d > 56 && off > 1.15)) continue;
    const v = d + off * 60 - (e.id === aim ? 45 : 0); if (v < score) { score = v; best = e.id; }
  }
  return best;
}
for (const [id, f] of [['#bite', bite], ['#baa', () => tx({ t: 'm' })]]) {
  const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); Snd.wake(); b.classList.add('down'); f(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('down'));
}
const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function keySteer() { let x = 0, y = 0; for (const k of keys) { x += DIR[k][0]; y += DIR[k][1]; } steer(x || y ? Math.atan2(y, x) : null); }
addEventListener('keydown', e => {
  if (!inGame() || e.target.tagName === 'INPUT') { if (e.key === 'Escape') chatOpen(false); return; } Snd.wake();
  if (DIR[e.key]) { e.preventDefault(); keys.add(e.key); keySteer(); } else if (!e.repeat && e.key === ' ') { e.preventDefault(); bite(); } else if (!e.repeat && e.key.toLowerCase() === 'b') tx({ t: 'm' });
});
addEventListener('keyup', e => { if (keys.delete(e.key)) keySteer(); });
addEventListener('blur', () => { if (keys.size || joy.id !== null) release(); });
document.addEventListener('touchmove', e => { if (inGame() && !e.target.closest('#chat')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('contextmenu', e => { if (inGame()) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && wantIn && !ws) { retry = 0; connect(); } });

// ---------- Image ----------
const TALL = new Set(['tree', 'pine', 'palm', 'cactus', 'shroom']);
function danceHint(now) {
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 9;
  for (let i = 0; i < 10; i++) { const a = i * 0.6283 + now * 0.42, x = 410 + Math.cos(a) * 260, y = 590 + Math.sin(a) * 260; g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(-9, -15); g.lineTo(9, 0); g.lineTo(-9, 15); g.stroke(); g.restore(); }
}
const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function interpolate(dt) {
  if (!snaps.length) return;
  const t = performance.now() - offset - (window.NET_DELAY || 85); let a = snaps[0], b = snaps[snaps.length - 1];
  for (let i = snaps.length - 1; i >= 0; i--) if (snaps[i].n <= t) { a = snaps[i]; b = snaps[i + 1] || a; break; }
  const k = b.n > a.n ? Math.max(0, Math.min(1, (t - a.n) / (b.n - a.n))) : 1;
  for (const [id, r] of b.m) {
    const q = a.m.get(id) || r; let e = ents.get(id); if (!e) ents.set(id, e = { id, walk: id, idle: 1, a: 0 });
    const far = Math.abs(r[1] - q[1]) + Math.abs(r[2] - q[2]) > 130, x = far ? r[1] : q[1] + (r[1] - q[1]) * k, y = far ? r[2] : q[2] + (r[2] - q[2]) * k;
    e.tint = round.tints ? id % 3 : 0; e.x = x; e.y = y; e.h = lerpA(q[3], r[3], k); e.st = q[4]; e.dp = r[5] || q[5]; e.live = true;
    if (e.st === 1) { e.walk += dt * 11; e.idle = 0; } else e.idle += dt;
    const p = reveal && reveal.get(id) || e.dp; e.wolf = !!p; if (p) { const q = P(p); e.color = q ? COLORS[q.color] : '#888'; e.name = q ? q.name : ''; } else e.name = '';
    e.a = Math.min(1, e.a + dt * 8);
  }
  for (const [id, e] of ents) if (!b.m.has(id)) { e.live = false; e.a -= dt * 6; if (e.a <= 0) ents.delete(id); }
  const u = a.x || {}, v = b.x || {}, mix = (p, q) => p && q && p.length === q.length ? q.map((n, i) => p[i] + (n - p[i]) * k) : q; dyn = { ...v };
  if (v.d) { dyn.d = mix(u.d, v.d); if (u.d) dyn.d[2] = lerpA(u.d[2], v.d[2], k); dyn.d[3] = v.d[3]; }
  if (v.l) dyn.l = v.l.map((q, i) => mix(u.l && u.l[i], q)); if (v.b) dyn.b = mix(u.b, v.b);
  const near = new Set();
  for (const r of b.w || []) {
    const q = (a.w || []).find(z => z[0] === r[0]) || r; let w = beasts.get(r[0]); if (!w) beasts.set(r[0], w = { beast: true, walk: 0 });
    w.x = q[1] + (r[1] - q[1]) * k; w.y = q[2] + (r[2] - q[2]) * k; w.h = lerpA(q[3], r[3], k); w.m = q[4]; w.walk += dt * (w.m === 2 ? 22 : w.m ? 0 : 9); near.add(r[0]);
  }
  for (const id of beasts.keys()) if (!near.has(id)) beasts.delete(id);
  const seen = new Set();
  for (const c of b.c) { const q = a.c.find(z => z[0] === c[0]) || c; crows.set(c[0], { x: q[1] + (c[1] - q[1]) * k, y: q[2] + (c[2] - q[2]) * k }); seen.add(c[0]); }
  for (const id of crows.keys()) if (!seen.has(id)) crows.delete(id);
}

let last = performance.now();
const extras = Array.from({ length: 7 }, (_, i) => ({ x: 40 + i * 70, y: 0, h: i % 2 ? 0 : 3.1, st: 1, walk: i, idle: 0, t: i * 0.6, row: i / 7, wolf: i === 4, color: '#e8433f' }));
function homeScene(dt, now) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); Draw.sky(g, SW, SH);
  extras.forEach(e => {
    e.t -= dt; if (e.t <= 0) { e.st = e.st ? 0 : 1; e.t = 1 + Math.random() * 3; if (e.st && Math.random() < 0.5) e.h = Math.PI - e.h; }
    if (e.st) { e.x += Math.cos(e.h) * 45 * dt; e.walk += dt * 8; e.idle = 0; } else e.idle += dt;
    if (e.x < 20) e.h = 0; if (e.x > SW - 20) e.h = Math.PI; e.x = Math.max(-20, Math.min(SW + 20, e.x)); e.y = SH * 0.8 + e.row * SH * 0.16; Draw.sheep(g, e, 2, now);
  });
}
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (ts - last) / 1000), now = ts / 1000; last = ts;
  if (!SW) layout();
  if (!inGame() || !round) return homeScene(dt, now);
  Snd.heat((beasts.size || howl || call || danceOn || rainEnd ? 1 : 0) + (late ? 1 : 0));
  interpolate(dt);
  const scale = view.s * dpr;
  if (dirty) { bg = Draw.field(cv.width, cv.height, { s: scale, x: view.x * dpr, y: view.y * dpr }, round); dirty = false; }
  shake = Math.max(0, shake - dt); const sx = shake ? Math.sin(now * 70) * shake * 16 * dpr : 0, sy = shake ? Math.cos(now * 57) * shake * 12 * dpr : 0;
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, sx, sy);
  g.setTransform(scale, 0, 0, scale, view.x * dpr + sx, view.y * dpr + sy);
  const my = ents.get(you), col = mine() ? COLORS[mine().color] : '#fff';
  if (round.flow) Draw.stream(g, round, now);
  if (dyn.b) Draw.tide(g, round, dyn.b, now);
  for (const l of dyn.l || []) Draw.lamp(g, l[0], l[1], now);
  if (danceOn) danceHint(now);
  if (dyn.g) Draw.gold(g, dyn.g[0], dyn.g[1], now);
  if (pow && performance.now() > pow.end + 600) { pow = null; powerBox(); }
  if (my && pow) Draw.aura(g, my.x, my.y, (pow.end - performance.now()) / pow.s / 1000, pow.k, now);
  if (call) { const z = round.zones[call.z]; g.strokeStyle = '#fff'; g.lineWidth = 7; g.globalAlpha = 0.55 + Math.sin(now * 8) * 0.4; g.beginPath(); g.arc(z.x, z.y, z.r + 12, 0, 7); g.stroke(); g.globalAlpha = 1; }
  if (you) round.patches.forEach((p, i) => { if (mask & (1 << i)) { g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(p.x - 18, p.y + 6); g.lineTo(p.x - 4, p.y + 20); g.lineTo(p.x + 22, p.y - 12); g.stroke(); } });
  if (my) { g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.ellipse(my.x, my.y + 25, 40, 13, 0, 0, 7); g.stroke(); }
  for (const w of beasts.values()) if (w.m === 1) Draw.lane(g, w, now);
  aim = you ? pickAim(my) : 0;
  const items = [...ents.values(), ...beasts.values(), ...(dyn.d ? [{ dog: true, x: dyn.d[0], y: dyn.d[1], h: dyn.d[2], bark: dyn.d[3] }] : []), ...(dyn.o || []).map(o => ({ item: true, x: o[0], y: o[1], i: o[2] })), ...round.obstacles.filter(o => TALL.has(o.k)).map(o => ({ tree: o, y: o.y }))].sort((a, b) => a.y - b.y);
  for (const e of items) {
    if (e.tree) { g.globalAlpha = 0.94; Draw.tall(g, e.tree, round, now); g.globalAlpha = 1; continue; }
    if (e.dog) { Draw.dog(g, e, now); continue; }
    if (e.beast) { Draw.beast(g, e, now); continue; }
    if (e.item) { Draw.item(g, e.x, e.y, (LEVELS.powers[e.i] || {}).i || '?', now); continue; }
    g.globalAlpha = Math.max(0, e === my && pow && pow.k === 'cape' ? 0.45 : e.a); Draw.sheep(g, e, scale, now); g.globalAlpha = 1;
  }
  for (const q of dyn.f || []) Draw.falling(g, q[0], q[1], q[2] / 100, round.fall.k);
  Draw.air(g, round, now, performance.now() < rainEnd && round.pack !== 'hiver');
  fog(dt, my);
  g.setTransform(scale, 0, 0, scale, view.x * dpr, view.y * dpr); g.textAlign = 'center';
  for (const e of ents.values()) if (e.name) { g.font = '800 22px ui-rounded,system-ui,sans-serif'; Draw.label(g, e.name, e.x, e.y - 52, '#fff'); }
  { const q = aim && ents.get(aim), ready = performance.now() >= cdUntil; if (q) Draw.target(g, q.x, q.y, col, ready, now); $('#bite').classList.toggle('lock', !!q && ready); }
  if (my) {
    const fresh = performance.now() - youAt < 1600, y = my.y - 50 - Math.abs(Math.sin(now * 4)) * 7, big = S.phase === 'intro' || fresh ? 2.1 : 1;
    if (pow && pow.k === 'flair' && nose !== null) Draw.scent(g, my.x, my.y, nose, now);
    g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(my.x - 10 * big, y - 12 * big); g.lineTo(my.x + 10 * big, y - 12 * big); g.lineTo(my.x, y); g.closePath(); g.stroke(); g.fill();
    if (S.phase === 'intro' || fresh) { g.font = '900 34px ui-rounded,system-ui,sans-serif'; Draw.label(g, 'C’est toi', Math.max(90, Math.min(round.W - 90, my.x)), y - 36, '#fff'); }
  }
  if (howl) { if (performance.now() > howl.end || S.phase !== 'play') howl = null; else for (const [x, y] of howl.at) Draw.warn(g, Math.max(46, Math.min(round.W - 46, x)), Math.min(round.H - 40, y), now); }
  for (const [id, c] of crows) { const p = P(id); if (p) Draw.crow(g, c.x, c.y, COLORS[p.color], p.name, now); }
  fx = fx.filter(f => {
    f.t += dt; const k = f.t / f.d; if (k >= 1) return false; g.globalAlpha = 1 - k * k; g.font = '900 24px ui-rounded,system-ui,sans-serif';
    if (f.k === 'baa') Draw.label(g, 'Bêê', f.e.x, f.e.y - 44 - k * 18, '#fff');
    else if (f.k === 'wool') Draw.tufts(g, f.x, f.y, k);
    else if (f.k === 'word') { g.font = '900 30px ui-rounded,system-ui,sans-serif'; Draw.label(g, f.s, f.x, f.y - k * 26, f.c); }
    else if (f.k === 'caw') { const c = crows.get(f.p); if (c) Draw.label(g, 'Croâ !', c.x + 48, c.y - 6 - k * 12, '#ffd23f'); }
    else for (let i = 0; i < 9; i++) { const a = i * 0.7; Draw.circ(g, f.x + Math.cos(a) * k * 62, f.y + Math.sin(a) * k * 40, 13 * (1 - k), '#fffaf0'); }
    g.globalAlpha = 1; return true;
  });
  const cd = Math.max(0, (cdUntil - performance.now()) / biteCd() * 100); $('#bite').style.setProperty('--cd', (you ? cd : 0) + '%');
  if (introEnd && my) $('#card').classList.toggle('top', view.y + (my.y + 45) * view.s > SH - 16 - $('#card').offsetHeight);
  if (introEnd) { const s = Math.ceil((introEnd - performance.now()) / 1000); $('#card').children[2].textContent = s > 0 ? 'Repère ton mouton, départ dans ' + s : 'C’est parti !'; if (s <= 0) introEnd = 0; }
}
const fogCv = document.createElement('canvas');
function fog(dt, my) {
  if (!round.sight || S.phase !== 'play' || !my) return;
  const target = lightning ? 2200 : round.sight; fogR += (target - fogR) * Math.min(1, dt * (lightning ? 14 : 6));
  g.setTransform(1, 0, 0, 1, 0, 0);
  const q = 4, w = Math.ceil(cv.width / q), h = Math.ceil(cv.height / q), k = view.s * dpr / q; if (fogCv.width !== w || fogCv.height !== h) { fogCv.width = w; fogCv.height = h; }
  const c = fogCv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h);
  c.fillStyle = round.night ? 'rgba(17,16,44,.95)' : round.pack === 'hiver' ? 'rgba(232,240,250,.96)' : 'rgba(178,190,216,.96)'; c.fillRect(0, 0, w, h);
  c.setTransform(k, 0, 0, k, view.x * dpr / q, view.y * dpr / q); c.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of [[my.x, my.y, fogR], ...(round.lights || []).map(l => [l.x, l.y, l.r + 24])]) { const gr = c.createRadialGradient(x, y, r * 0.6, x, y, r); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  g.imageSmoothingEnabled = true; g.drawImage(fogCv, 0, 0, w * q, h * q);
}

// ---------- Démarrage ----------
// Dernière mise à jour visible, les précédentes repliées.
(window.NEWS || []).forEach((n, i) => {
  const box = el(i ? 'details' : 'div'), ul = el('ul');
  if (i) box.append(el('summary', n.title)); else { const h = el('p', undefined, 'when'); h.append(el('b', n.title), el('small', n.date)); box.append(h); }
  for (const [t, d] of n.items) { const li = el('li'); li.append(el('b', t), ' : ' + d); ul.append(li); }
  box.append(ul); $('#news').append(box);
});
try { $('#name').value = localStorage.getItem('beeluff-name') || ''; } catch {}
const urlCode = ((WEB ? location.hash.slice(1) : new URLSearchParams(location.search).get('r')) || '').toUpperCase().slice(0, 4);
if (urlCode) { $('#code').value = urlCode; $('#create').hidden = !WEB; }
$('#name').addEventListener('input', e => { try { localStorage.setItem('beeluff-name', e.target.value.trim()); } catch {} });
if (WEB) watchGames(openGames);
try { const s = JSON.parse(store('beeluff')); if (s && s.token && (!urlCode || s.code === urlCode)) connect(s); } catch {}
// Tuto des nouveautés : une seule fois par mise à jour sur ce téléphone. Jamais devant quelqu'un qui rejoint une partie.
const tour = (window.NEWS || [])[0] || {};
function tourClose() { $('#tour').hidden = true; }
function tourOpen() {
  if (!tour.slides || S || ws || urlCode) return;
  try { if (localStorage.getItem('beeluff-news') === tour.id) return; localStorage.setItem('beeluff-news', tour.id); } catch { if (store('beeluff-news') === tour.id) return; store('beeluff-news', tour.id); }
  const box = $('#slides'), dots = $('#dots'), next = $('#tnext'), n = tour.slides.length; let at = 0;
  for (const [i, t, d] of tour.slides) { const s = el('div'); s.append(el('i', i), el('h2', t), el('p', d)); box.append(s); dots.append(el('i')); }
  const mark = () => { at = Math.max(0, Math.min(n - 1, Math.round(box.scrollLeft / (box.clientWidth || 1)))); [...dots.children].forEach((x, i) => x.classList.toggle('on', i === at)); next.textContent = at === n - 1 ? 'C’est parti !' : 'Suivant'; };
  box.onscroll = mark; next.onclick = () => { Snd.tap(); if (at >= n - 1) return tourClose(); box.scrollTo({ left: (at + 1) * box.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  $('#tclose').onclick = tourClose; addEventListener('keydown', e => { if (e.key === 'Escape') tourClose(); }); $('#tour').hidden = false; mark();
}
// Lien d'invitation : pseudo déjà connu, on entre directement ; sinon il ne reste que le pseudo à écrire.
function invited(c) {
  if (S || ws || !/^[A-Z]{4}$/.test(c)) return; tourClose(); $('#code').value = c;
  if ($('#name').value.trim()) enter({ t: 'join', code: c }); else { err('Écris ton pseudo, puis touche « Rejoindre ».'); $('#name').focus(); }
}
$('#name').onkeydown = e => { if (e.key === 'Enter' && $('#code').value.trim().length === 4) $('#join').click(); };
if (urlCode) invited(urlCode);
tourOpen();
if (WEB) addEventListener('hashchange', () => invited(location.hash.slice(1).toUpperCase()));
paint(); requestAnimationFrame(frame);
window.READY = true;
