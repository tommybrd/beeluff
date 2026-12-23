'use strict';
// Tests d'écran : de vrais « téléphones » (Chrome sans fenêtre) avec de vrais touchers, sur les deux versions du jeu.
// Vérifie que tout s'affiche, que rien ne se chevauche, que le joystick déplace, et qu'un joueur peut en croquer un autre.
const assert = require('assert'), { spawn, execFileSync } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), WebSocket = require('ws');
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && fs.existsSync(p));
if (!CHROME) { console.log('Tests d’écran ignorés : Google Chrome est introuvable (variable CHROME).'); process.exit(0); }
const PHONES = [['petit Android', 320, 568], ['Android étroit', 360, 640], ['iPhone SE avec barres', 375, 553], ['iPhone SE', 375, 667], ['iPhone avec barres', 390, 664], ['iPhone', 393, 852], ['grand Android', 412, 915], ['iPhone Max', 430, 932], ['écran très court', 360, 480], ['couché', 844, 390], ['tablette', 768, 1024]];
const WIFI = 3391, WEB = 3392, PAGES = 3393, BROKER = 3394, wait = ms => new Promise(r => setTimeout(r, ms)), kids = [];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'beeluff-'));
const end = c => { for (const k of kids) k.kill(); setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} process.exit(c); }, 400); };

class Page {
  constructor(cdp, id, sid) { Object.assign(this, { cdp, id, sid, errors: [] }); cdp.on.set(sid, m => {
    if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) this.errors.push(m.params.response.status + ' ' + m.params.response.url);
  }); }
  send(method, params) { return this.cdp.send(method, params, this.sid); }
  async js(expression) { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(expression.slice(0, 80) + ' → ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; }
  async until(x, what, ms = 9000) { for (const t = Date.now(); Date.now() - t < ms; await wait(60)) if (await this.js(x).catch(() => false)) return; throw new Error('jamais arrivé : ' + what + ' | erreurs : ' + this.errors.join(' ; ')); }
  size(w, h) { return this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); }
  touch(type, ...p) { return this.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) }); }
  async tap(sel) {
    // Le centre doit être visible à l'écran et rien ne doit le recouvrir.
    const r = await this.js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return 'absent'; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); return t && (t === e || e.contains(t)) ? [x, y] : 'recouvert par ' + (t && (t.id || t.tagName)); })()`);
    assert(Array.isArray(r), sel + ' intouchable : ' + r); await this.touch('touchStart', r); await wait(40); await this.touch('touchEnd');
  }
}
async function chrome() {
  const p = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + tmp, '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); kids.push(p);
  const url = await new Promise((ok, no) => { let s = ''; p.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('Chrome ne démarre pas')), 15000).unref(); });
  const ws = new WebSocket(url), wait4 = new Map(), on = new Map(); let n = 0; await new Promise(r => ws.on('open', r));
  ws.on('message', d => { const m = JSON.parse(d); if (m.id) { const [ok, no] = wait4.get(m.id); wait4.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } else on.get(m.sessionId)?.(m); });
  const cdp = { on, send: (method, params = {}, sessionId) => new Promise((ok, no) => { wait4.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); }) };
  // Le tuto des nouveautés est marqué comme déjà vu, sauf dans le test qui le concerne.
  const seen = `try { localStorage.setItem('beeluff-news', '${fs.readFileSync(path.join(__dirname, 'public/news.js'), 'utf8').match(/id: '([^']+)'/)[1]}'); } catch {}`;
  cdp.open = async (url, w, h, before, fresh) => {
    before = (fresh ? '' : seen) + (before || '');
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true }), { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }), g = new Page(cdp, targetId, sessionId);
    await g.send('Runtime.enable'); await g.send('Network.enable'); await g.send('Page.enable'); await g.size(w, h); await g.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (before) await g.send('Page.addScriptToEvaluateOnNewDocument', { source: before });
    await g.send('Page.navigate', { url }); await g.until('window.READY === true', 'chargement du jeu'); return g;
  };
  cdp.close = g => cdp.send('Target.closeTarget', { targetId: g.id }); return cdp;
}

// Contrôle d'un écran de jeu : tout visible, rien de coupé, rien qui se chevauche, champ réellement dessiné.
async function screen(g, w, h, label) {
  await g.size(w, h); await wait(450);
  const r = await g.js(`(() => { const box = s => { const e = document.querySelector(s), b = e.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width, h: b.height, vis: getComputedStyle(e).visibility !== 'hidden' && b.width > 0 }; };
    const f = { x: view.x, y: view.y + 34 * view.s, r: view.x + round.W * view.s, b: view.y + (round.H + 20) * view.s }, c = cv.getContext('2d'), col = new Set();
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) col.add([...c.getImageData((f.x + (f.r - f.x) * i / 12) * dpr, (f.y + (f.b - f.y) * j / 12) * dpr, 1, 1).data].join());
    return { f, colors: col.size, joy: box('#joy'), bite: box('#bite'), baa: box('#baa'), talk: box('#talk'), snd: box('#snd'), quit: box('#quit'), wolves: box('#wolves'), menu: menu.hidden || getComputedStyle(menu).display === 'none', scroll: document.documentElement.scrollWidth, cw: cv.width, dpr }; })()`);
  const at = label + ' ' + w + '×' + h + ' : ', hit = (a, b) => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1;
  assert(r.menu, at + 'le menu cache le jeu'); assert(r.scroll <= w, at + 'la page déborde'); assert.equal(r.cw, Math.round(w * r.dpr), at + 'toile mal dimensionnée'); assert(r.colors > 8, at + 'champ vide (' + r.colors + ' couleurs)');
  assert(r.f.x >= -1 && r.f.r <= w + 1 && r.f.y >= 0 && r.f.b <= h + 1, at + 'champ coupé ' + JSON.stringify(r.f)); assert(r.f.r - r.f.x >= Math.min(w, h) * 0.5, at + 'champ trop petit : ' + Math.round(r.f.r - r.f.x));
  for (const k of ['joy', 'bite', 'baa', 'talk', 'snd', 'quit', 'wolves']) { const b = r[k]; assert(b.vis, at + k + ' invisible'); assert(b.x >= -1 && b.y >= -1 && b.r <= w + 1 && b.b <= h + 1, at + k + ' hors écran ' + JSON.stringify(b)); }
  for (const [k, m] of [['joy', 66], ['bite', 58], ['baa', 36], ['talk', 36]]) { assert(r[k].w >= m, at + k + ' trop petit : ' + Math.round(r[k].w)); assert(!hit(r[k], r.f), at + k + ' cache le champ'); }
  for (const [a, b] of [['joy', 'bite'], ['joy', 'baa'], ['talk', 'baa'], ['talk', 'joy'], ['talk', 'bite'], ['bite', 'baa'], ['wolves', 'snd'], ['snd', 'quit']]) assert(!hit(r[a], r[b]), at + a + ' chevauche ' + b);
}

// Petit service de mise en relation local, au protocole PeerJS : les tests ne dépendent pas d'Internet.
function broker() {
  const ids = new Map(), s = http.createServer((q, a) => a.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('id' + Math.random().toString(36).slice(2)));
  new WebSocket.Server({ server: s }).on('connection', (ws, q) => {
    const id = new URL(q.url, 'http://x').searchParams.get('id'), say = (w, m) => w.send(JSON.stringify(m));
    if (ids.has(id)) { say(ws, { type: 'ID-TAKEN', payload: {} }); return ws.close(); }
    ids.set(id, ws); say(ws, { type: 'OPEN' }); ws.on('close', () => { if (ids.get(id) === ws) ids.delete(id); });
    ws.on('message', d => { const m = JSON.parse(d); if (m.type === 'HEARTBEAT') return; const to = ids.get(m.dst); if (to) say(to, { ...m, src: id }); else if (m.type === 'OFFER') say(ws, { type: 'EXPIRE', src: m.dst, payload: {} }); });
  }); return new Promise(r => s.listen(BROKER, '127.0.0.1', r));
}
const LOCAL = `window.P2P_OPTS = { host: '127.0.0.1', port: ${BROKER}, path: '/', secure: false };`;
// Accueil : nouveautés lisibles, sans repousser les boutons ni déborder, et cachées dans la salle.
async function home(cdp, base, name) {
  const g = await cdp.open(base, 390, 664, LOCAL);
  await g.js(`$('#name').value = 'Ana'`);
  for (const [n, w, h] of PHONES) {
    await g.size(w, h); await wait(150); await g.js(`menu.scrollTop = 0`);
    const r = await g.js(`(() => { const b = s => document.querySelector(s).getBoundingClientRect(), n = b('#news'), m = menu; return { create: b('#create').bottom, l: n.left, r: n.right, h: n.height, under: n.top >= b('#home').bottom, wide: m.scrollWidth <= m.clientWidth, items: document.querySelectorAll('#news > div li').length }; })()`);
    assert(r.items > 0 && r.h > 80 && r.under && r.l >= 0 && r.r <= w && r.wide, name + ', nouveautés, ' + n + ' ' + JSON.stringify(r)); if (h >= 553) assert(r.create <= h, name + ' : « Créer » hors écran, ' + n + ' ' + r.create);
    await g.tap('#news li:last-child'); await g.tap('#create');  await g.until(`S && code && $('#news').hidden && !$('#lobby').hidden`, 'salle sans nouveautés, ' + name + ', ' + n + ' : ' + await g.js(`$('#err').textContent`));
    const c = await g.js(`(() => { const a = $('#link').getBoundingClientRect(), b = $('#copy').getBoundingClientRect(); return { link: $('#link').value, ok: a.left >= 0 && a.width > 90 && a.right <= b.left && b.right <= innerWidth }; })()`); assert(c.ok && c.link.includes(await g.js('code')), name + ' : lien mal affiché, ' + n + ' ' + JSON.stringify(c)); await g.js(`tx({ t: 'leave' })`); await g.until(`!S && !$('#news').hidden`, 'retour accueil');
  }
  await g.size(390, 664); await g.tap('#news summary'); await g.until(`$('#news details').open`, 'anciennes nouveautés'); assert.deepEqual(g.errors, []); await cdp.close(g); console.log('ok accueil et nouveautés,', name);
}
// Liaison directe : mauvais code, page rechargée en pleine partie, départ de l'hôte.
async function links(cdp, base) {
  const A = await cdp.open(base, 390, 664, LOCAL), B = await cdp.open(base, 390, 664, LOCAL); await A.js(`$('#name').value = 'Ana'`); await B.js(`$('#name').value = 'Bob'; $('#code').value = 'ZZZZ'`);
  await B.tap('#join'); await B.until(`$('#err').textContent.startsWith('Aucune partie')`, 'message pour un mauvais code', 15000);
  await A.tap('#create'); await A.until(`S && code`, 'salle'); const code = await A.js('code'); await A.until(`$('#qr').src.startsWith('data:image')`, 'QR code');
  await B.js(`$('#code').value = '${code}'`); await B.tap('#join'); await B.until('S && S.players.length === 2', 'Bob entre', 15000); await A.js(`tx({ t: 'cfg', cfg: { maps: ['trefles'] } })`); await A.tap('#start'); await B.until(`S.phase === 'play' && you`, 'manche', 12000);
  const you = await B.js('you'); await B.send('Page.reload'); await wait(500); await B.until(`window.READY && S && S.phase === 'play' && you === ${you} && ents.size > 10`, 'Bob retrouve son mouton après rechargement', 15000); assert.equal(await A.js('S.players.length'), 2, 'pas de joueur en double');
  await A.js(`tx({ t: 'leave' })`); await B.until(`$('#err').textContent.includes('hôte a fermé')`, 'Bob prévenu du départ de l’hôte', 8000); assert.deepEqual([...A.errors, ...B.errors], []);
  await cdp.close(A); await cdp.close(B); console.log('ok liaison directe : mauvais code, rechargement, départ de l’hôte');
}
// Lien d'invitation : copié d'un doigt, il mène droit dans la partie.
async function invite(cdp, base, name) {
  const A = await cdp.open(base, 390, 664, LOCAL); await A.js(`$('#name').value = 'Ana'`); await A.tap('#create'); await A.until(`S && code && $('#link').value`, 'lien');
  await A.js(`window.__copied = ''; document.addEventListener('copy', () => { __copied = String(getSelection()) || $('#link').value; }); if (navigator.clipboard) navigator.clipboard.writeText = async t => { __copied = t; }; 1`);
  await A.tap('#copy'); await A.until(`$('#copy').textContent === 'Copié !'`, 'confirmation de copie'); const url = await A.js('__copied'); assert.equal(url, await A.js(`$('#link').value`)); const code = await A.js('code'); assert(url.endsWith(code));
  const to = base + url.slice(url.search(/[#?]/));
  // Première visite : seulement le pseudo à écrire.
  const B = await cdp.open(to, 390, 664, LOCAL + `if (!sessionStorage.vu) { sessionStorage.vu = 1; localStorage.removeItem('beeluff-name'); }`); assert.equal(await B.js(`$('#code').value`), code); assert(await B.js(`$('#err').textContent.includes('pseudo')`)); await B.js(`$('#name').value = 'Bob'`); await B.tap('#join'); await A.until('S.players.length === 2', name + ' : Bob entre par le lien', 15000);
  // Pseudo déjà connu : entrée directe, sans rien toucher.
  const C = await cdp.open(to, 390, 664, LOCAL + `localStorage.setItem('beeluff-name', 'Cléo');`); await C.until(`S && S.players.length === 3`, name + ' : entrée directe', 15000);
  await C.js(`tx({ t: 'leave' })`); await C.until(`!S && !location.href.includes('${code}') && !$('#create').hidden`, 'adresse nettoyée en quittant'); for (const g of [A, B, C]) { assert.deepEqual(g.errors, []); await cdp.close(g); }
  console.log('ok lien d’invitation,', name);
}
// Tuto : montré une fois, se glisse au doigt, se ferme avec la croix, et ne revient pas.
async function tour(cdp, base, name) {
  const g = await cdp.open(base, 390, 664, LOCAL, true); await g.js(`localStorage.removeItem('beeluff-news')`); await g.send('Page.reload'); await wait(500); await g.until(`window.READY && !$('#tour').hidden`, name + ' : tuto affiché');
  for (const [n, w, h] of PHONES) { await g.size(w, h); await wait(150); const r = await g.js(`(() => { const o = ['#tclose', '#tnext', '#tour .card'].map(s => { const b = $(s).getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }), p = $('#slides p').getBoundingClientRect(), s = $('#slides').getBoundingClientRect(); return [...o, p.top >= s.top && p.bottom <= s.bottom + 1]; })()`); assert(r.every(Boolean), name + ' : tuto coupé, ' + n + ' ' + r); }
  await g.size(390, 664); await wait(200); await g.js(`$('#slides').scrollLeft = 0`); const on = `[...$('#dots').children].findIndex(x => x.classList.contains('on'))`;
  await g.touch('touchStart', [320, 300]); for (let x = 300; x >= 60; x -= 30) { await g.touch('touchMove', [x, 300]); await wait(16); } await g.touch('touchEnd'); await g.until(on + ' === 1', name + ' : glisser au doigt');
  const n = await g.js(`$('#dots').childElementCount`); for (let i = 2; i < n; i++) { await wait(450); await g.tap('#tnext'); await g.until(on + ' === ' + i, 'écran ' + i); } await wait(450); assert.equal(await g.js(`$('#tnext').textContent`), 'C’est parti !'); await g.tap('#tnext'); await g.until(`$('#tour').hidden`, 'fin du tuto');
  await g.send('Page.reload'); await wait(500); await g.until('window.READY', 'rechargement'); assert(await g.js(`$('#tour').hidden`), name + ' : le tuto revient');
  await g.js(`localStorage.setItem('beeluff-news', 'ancienne'); 1`); await g.send('Page.reload'); await wait(500); await g.until(`window.READY && !$('#tour').hidden`, 'nouvelle mise à jour'); await g.tap('#tclose'); assert(await g.js(`$('#tour').hidden`)); await g.send('Page.reload'); await wait(500); await g.until('window.READY', 'rechargement'); assert(await g.js(`$('#tour').hidden`), name + ' : le tuto revient après la croix');
  assert.deepEqual(g.errors, []); await cdp.close(g);
  const v = await cdp.open(base + (name === 'Wi-Fi' ? '?r=' : '#') + 'ZZZZ', 390, 664, LOCAL + `try { localStorage.removeItem('beeluff-news'); localStorage.removeItem('beeluff-name'); } catch {}`, true); assert(await v.js(`$('#tour').hidden && localStorage.getItem('beeluff-news') === null`), name + ' : tuto devant un invité'); await cdp.close(v); console.log('ok tuto,', name);
}
// Chat à deux : smiley, phrase et texte libre, dans la salle puis en jeu, clavier ouvert compris.
async function chat(cdp, base, name) {
  const A = await cdp.open(base, 390, 664, LOCAL); await A.js(`$('#name').value = 'Ana'`); await A.tap('#create'); await A.until('S && code', 'salle'); const code = await A.js('code'), B = await cdp.open(base, 360, 640, LOCAL + `localStorage.setItem('beeluff-name', 'Bob');`);
  await B.js(`$('#code').value = '${code}'`); await B.tap('#join'); await A.until('S.players.length === 2', 'Bob entre', 15000); await B.until(`S && !$('#lobby').hidden`, 'salle chez Bob', 9000); const last = `($('#log').lastChild || {}).textContent`;
  await B.tap('#ltalk'); await B.tap('#smileys button'); await A.until(last + ` === 'Bob😂'`, name + ' : smiley'); await A.tap('#ltalk'); await A.tap('#phrases button'); await B.until(last + ` === 'AnaEt voilà, croqué !'`, name + ' : phrase');
  await B.tap('#ltalk'); await B.tap('#ctext'); await B.send('Input.insertText', { text: '<b>Salut</b> Ana é' }); await B.tap('#cform button'); await A.until(last + ` === 'Bob<b>Salut</b> Ana é'`, name + ' : texte libre'); assert(await B.js(`$('#chat').hidden`));
  await A.js(`tx({ t: 'cfg', cfg: { maps: ['trefles'] } })`); await A.tap('#start'); await B.until(`S.phase === 'play' && you`, 'manche', 12000); await wait(1800);
  // Icônes : trois états du son, sortie en deux touchers ; pouvoir et mini-points affichés sans rien cacher.
  for (const s of ['1', '2', '0']) { await A.tap('#snd'); assert.equal(await A.js(`$('#snd').dataset.m`), s); assert(await A.js(`[...document.querySelectorAll('#snd span')].filter(x => x.getBoundingClientRect().width > 10).length === 1`), 'icône du son'); }
  for (const [n, w, h] of PHONES) { await A.size(w, h); await wait(120); const o = await A.js(`(() => { event({ k: 'power', i: 3, s: 8 }); event({ k: 'oops', n: 4 }); const b = s => $(s).getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, p = b('#power'), c = b('#counts'); const r = { pin: p.width > 26 && p.left >= 0 && p.right <= innerWidth && p.top >= 0, cin: c.width > 30 && c.right <= innerWidth, hits: ['#bite', '#joy', '#baa', '#talk', '#snd', '#quit', '#wolves', '#minis', '#clovers'].filter(s => hit(p, b(s))), chits: ['#snd', '#quit', '#wolves', '#bite'].filter(s => hit(c, b(s))), t: $('#minis').textContent, over: innerHeight > innerWidth && p.left < view.x + round.W * view.s && p.bottom > view.y + 84 * view.s, sign: innerHeight > innerWidth && p.left < view.x + 215 * view.s }; pow = null; powerBox(); return r; })()`); assert(o.pin && o.cin && !o.over && !o.sign && !o.hits.length && !o.chits.length && o.t === '🐑 4/10', name + ' : pouvoir mal affiché, ' + n + ' ' + JSON.stringify(o)); }
  await A.size(390, 664);
  const v = await B.js('JSON.stringify(view)'), at = await B.js('(() => { const e = ents.get(you); return [e.x, e.y]; })()'); await B.tap('#talk'); await B.tap('#ctext'); await B.size(360, 340); await wait(500);
  const k = await B.js(`(() => { const i = $('#cform').getBoundingClientRect(); return { top: i.top, bottom: i.bottom, h: innerHeight, view: JSON.stringify(view) }; })()`); assert(k.top >= 0 && k.bottom <= k.h, name + ' : champ de texte caché par le clavier ' + JSON.stringify(k)); assert.equal(k.view, v, 'le champ de jeu bouge avec le clavier');
  await B.send('Input.insertText', { text: 'b b en jeu' }); await B.tap('#cform button'); await B.size(360, 640); await A.until(`[...document.querySelectorAll('#feed .msg')].some(m => m.textContent === 'Bobb b en jeu')`, name + ' : message en jeu'); const f = await A.js(`(() => { const b = $('#feed').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top > 60 && b.bottom < $('#joy').getBoundingClientRect().top + 30; })()`); assert(f, name + ' : messages mal placés');
  await wait(500); assert.equal(await B.js('JSON.stringify(view)'), v, 'écran rétabli'); const to = await B.js('(() => { const e = ents.get(you); return [e.x, e.y]; })()'); assert(Math.hypot(to[0] - at[0], to[1] - at[1]) < 60, 'écrire ne doit pas faire bouger le mouton');
  await B.tap('#quit'); assert(await B.js(`!!S && $('#quit').classList.contains('sure')`), 'un toucher ne quitte pas'); await B.tap('#quit'); await B.until('!S', 'quitter en deux touchers');
  for (const g of [A, B]) { assert.deepEqual(g.errors, []); await cdp.close(g); } console.log('ok chat, icônes et pouvoirs,', name);
}
async function play(cdp, kind, base, old, extra) {
  const A = await cdp.open(base, 390, 664, old || extra); await A.js(`$('#name').value = 'Ana'`); await A.tap('#create'); await A.until(`S && S.phase === 'lobby' && code`, 'salle créée');
  const code = await A.js('code'), B = await cdp.open(base + (kind === 'wifi' ? '?r=' : '#') + code, 360, 640, (old || extra || '') + `localStorage.setItem('beeluff-name', 'Bob');`);
  await B.js(`$('#name').value = 'Bob'; $('#code').value = ${JSON.stringify(code)}`); if (!await B.js('!!(S || ws)')) await B.tap('#join'); await B.until(`S && S.players.length === 2`, 'second joueur', 15000); assert(await B.js(`S.players.some(p => p.name === 'Bob')`), 'pseudo de Bob'); await A.until(`S.players.length === 2`, 'Bob visible chez Ana');
  // Choix des mondes au doigt : tout, puis seulement le premier.
  assert.equal(await A.js(`$('#wcount').textContent`), '35 sur 35'); await A.tap('#wbox summary');
  for (const p of await A.js('Object.keys(LEVELS.packs)')) await A.tap(`[data-pack=${p}]`).then(() => wait(250));
  await A.tap('[data-w=trefles]'); await A.until(`S.cfg.maps.length <= 6 && S.cfg.maps.includes('trefles')`, 'mondes décochés');
  for (const k of await A.js(`S.cfg.maps.filter(k => k !== 'trefles')`)) { await A.tap(`[data-w=${k}]`); await wait(250); } await A.until(`S.cfg.maps.join() === 'trefles'`, 'un seul monde choisi');
  await A.tap('#cfg [data-k=flock] [data-v="18"]'); await A.tap('#start');
  for (const g of [A, B]) await g.until(`S.phase === 'play' && you && ents.get(you)`, 'début de manche', 12000);
  if (!old) for (const [n, w, h] of PHONES) await screen(A, w, h, kind + ', ' + n); else await screen(A, 375, 667, kind + ', ancien téléphone');
  await A.size(390, 664); await B.size(360, 640); await wait(450);
  // Au joystick seulement : Ana rejoint Bob, le vise, et le croque.
  const J = await A.js('[joyHome.x, joyHome.y]'), bob = await B.js('you'), pos = `(() => { const a = ents.get(you), b = ents.get(${bob}); return a && b ? [a.x, a.y, b.x, b.y, aim, S.phase] : null; })()`;
  // Le joystick déplace bien le mouton : cap vers le centre du champ pendant 0,7 s.
  const from = await A.js(pos), h = Math.atan2(700 - from[1], 250 - from[0]); await A.touch('touchStart', J); await A.touch('touchMove', [J[0] + Math.cos(h) * 40, J[1] + Math.sin(h) * 40]); await wait(700);
  const moved = await A.js(pos); assert(Math.hypot(moved[0] - from[0], moved[1] - from[1]) > 20, kind + ' : le joystick ne déplace pas le mouton'); let hit = false;
  for (let turn = 0; turn < 5 && !hit; turn++) {
  if (turn) { await wait(2500); await A.touch('touchStart', J); } let ok = false, side = 0, prev = null, stuck = 0;
  for (const t = Date.now(); Date.now() - t < 26000 && !ok; await wait(70)) {
    const p = await A.js(pos); if (!p || p[5] !== 'play') break; if (p[4] === bob) { ok = true; break; }
    if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 1.5) { if (++stuck > 5) { side = 12; stuck = 0; } } prev = p; const a = Math.atan2(p[3] - p[1], p[2] - p[0]) + (side-- > 0 ? 1.2 : 0); await A.touch('touchMove', [J[0] + Math.cos(a) * 40, J[1] + Math.sin(a) * 40]);
  }
  const to = await A.js(pos); assert(ok, kind + ' : impossible de viser l’autre joueur ' + JSON.stringify(to));
  await A.touch('touchEnd'); await wait(120); assert(await A.js(`!aim || $('#bite').classList.contains('lock')`), 'bouton Croquer pas allumé');
  // Un mouton peut passer devant : on note la cible entourée au moment exact de l'appui. Si c'est Bob, il doit mourir.
  if (!turn) await A.js(`window.__aim = -1; $('#bite').addEventListener('pointerdown', () => { __aim = aim; }, true); 1`); await A.tap('#bite'); await wait(900);
  hit = await A.js(`S.phase !== 'play' || !S.players.find(p => p.name === 'Bob').alive`); assert(hit || await A.js('__aim') !== bob, kind + ' : Bob était visé mais n’a pas été croqué');
  }
  assert(hit, kind + ' : Bob jamais croqué en 5 essais'); if (await A.js(`S.players.find(p => p.name === 'Bob').alive === false`)) assert(await A.js(`$('#banner').textContent.startsWith('Et voilà, croqué !') && (() => { const b = $('#banner b').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })()`), kind + ' : grand message absent'); await B.until(`S.phase !== 'play'`, 'fin de manche', 6000);
  for (const g of [A, B]) { await g.until(`$('#result').classList.contains('show')`, kind + ' : résultats affichés', 5000); assert(await g.js(`(() => { const b = $('#result').getBoundingClientRect(); return b.x >= 0 && b.right <= innerWidth + 1 && b.y >= 0 && b.bottom <= innerHeight + 1; })()`), kind + ' : résultats mal affichés'); assert.deepEqual(g.errors, [], kind + ' : erreurs dans la page'); }
  if (kind === 'web') { const m = await A.js('window.__max'); assert(m < 4096, 'message trop gros : ' + m); console.log('   message le plus gros :', m, 'octets sur 4096'); }
  await cdp.close(A); await cdp.close(B); console.log('ok', { wifi: 'version Wi-Fi ', web: 'page Claude   ', pages: 'GitHub Pages  ' }[kind], old ? 'sur ancien téléphone' : 'sur ' + PHONES.length + ' écrans', '+ joystick + croc entre joueurs');
}
async function everyMap(cdp) {
  const g = await cdp.open(`http://127.0.0.1:${WEB}/`, 390, 664), all = await g.js('[...world.keys()]'); await g.js(`$('#name').value = 'Test'`);
  for (const k of all) {
    await g.tap('#create'); await g.until(`S && S.phase === 'lobby'`, 'salle pour ' + k); await g.js(`tx({ t: 'cfg', cfg: { ai: 3, maps: ['${k}'] } })`); await g.until(`S.cfg.maps.join() === '${k}' && S.cfg.ai === 3`, k);
    await g.tap('#start'); await g.until(`S.phase === 'play' && round.map === '${k}' && ents.size > (round.sight ? 0 : 10)`, 'monde ' + k, 12000); await wait(700);
    await screen(g, 390, 664, k); assert.deepEqual(g.errors, [], k); await g.js(`tx({ t: 'leave' })`); await g.until('!S', 'quitter ' + k);
  }
  await cdp.close(g); console.log('ok', all.length, 'mondes affichés et animés sans erreur');
}

(async () => {
  execFileSync(process.execPath, [path.join(__dirname, 'site/build.js')], { stdio: 'ignore' });
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: WIFI }, stdio: ['ignore', 'pipe', 'inherit'] }); kids.push(srv); await new Promise(r => srv.stdout.once('data', r));
  const dist = path.join(__dirname, 'site/dist'), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
  await new Promise(r => http.createServer((q, s) => { const n = path.basename(new URL(q.url, 'http://x').pathname) || 'index.html'; if (n === 'favicon.ico') return s.writeHead(204).end(); try { let b = fs.readFileSync(n === 'faux-reseau.js' ? path.join(__dirname, 'site/test', n) : path.join(dist, n)); if (n === 'index.html') b = b.toString().replace('<script src="config.js">', '<script src="faux-reseau.js"></script><script src="config.js">'); s.writeHead(200, { 'Content-Type': T[path.extname(n)] }).end(b); } catch { s.writeHead(404).end(); } }).listen(WEB, '127.0.0.1', r));
  await broker(); await new Promise(r => http.createServer((q, s) => s.writeHead(200, { 'Content-Type': T['.html'] }).end(fs.readFileSync(path.join(__dirname, 'docs/index.html')))).listen(PAGES, '127.0.0.1', r));
  // Une page ne doit jamais demander un fichier que le serveur ne donne pas.
  const html = await (await fetch(`http://127.0.0.1:${WIFI}/`)).text(), files = [...html.matchAll(/(?:src|href)="([\w-]+\.(?:js|css)[^"]*)"/g)].map(m => m[1]); assert(files.length >= 5);
  for (const f of files) assert.equal((await fetch(`http://127.0.0.1:${WIFI}/${f}`)).status, 200, f); console.log('ok', files.length, 'fichiers servis');
  const cdp = await chrome(), old = 'delete CanvasRenderingContext2D.prototype.roundRect; delete Path2D.prototype.roundRect;';
  for (const [n, p] of [['Wi-Fi', WIFI], ['page Claude', WEB], ['GitHub Pages', PAGES]]) { await tour(cdp, `http://127.0.0.1:${p}/`, n); await home(cdp, `http://127.0.0.1:${p}/`, n); if (p !== WEB) await invite(cdp, `http://127.0.0.1:${p}/`, n); await chat(cdp, `http://127.0.0.1:${p}/`, n); }
  await play(cdp, 'wifi', `http://127.0.0.1:${WIFI}/`); await play(cdp, 'web', `http://127.0.0.1:${WEB}/`); await play(cdp, 'pages', `http://127.0.0.1:${PAGES}/`, null, LOCAL); await links(cdp, `http://127.0.0.1:${PAGES}/`); await play(cdp, 'wifi', `http://127.0.0.1:${WIFI}/`, old); await everyMap(cdp);
  console.log('Tests d’écran : tout est bon.'); end(0);
})().catch(e => { console.error('ÉCHEC', e.message); end(1); });
