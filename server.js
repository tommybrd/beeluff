'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Room } = require('./game');
const { LEVELS } = require('./maps');

const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
// Fichiers lus une seule fois au démarrage : pages et règles viennent toujours de la même version,
// même si le dossier est modifié pendant une partie.
const FILES = new Map(fs.readdirSync(PUB).filter(f => TYPES[path.extname(f)]).map(f => ['/' + f, fs.readFileSync(path.join(PUB, f))]));
FILES.set('/levels.js', Buffer.from('window.LEVELS = ' + JSON.stringify(LEVELS) + ';'));
const VERSION = crypto.createHash('sha1').update([...FILES.values()].join('')).digest('hex').slice(0, 8);
FILES.set('/index.html', Buffer.from(FILES.get('/index.html').toString().replace(/(src|href)="([\w-]+\.(?:js|css))"/g, `$1="$2?v=${VERSION}"`)));
const rooms = new Map();
let port = Number(process.env.PORT) || 3000;

function lanIP() {
  const list = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  return list.find(a => a.startsWith('192.168.')) || list.find(a => /^(10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)) || list[0] || 'localhost';
}
// En ligne, l'adresse interne de la machine n'a pas à être envoyée aux joueurs.
const ONLINE = process.env.NODE_ENV === 'production';
const lanURL = () => ONLINE ? '' : `http://${lanIP()}:${port}`;

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/sante') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
    if (u.pathname === '/qr.svg') {
      const d = (u.searchParams.get('u') || '').slice(0, 200);
      if (!/^https?:\/\//.test(d)) { res.writeHead(400); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(await QRCode.toString(d, { type: 'svg', margin: 1, color: { dark: '#2b1b3dff', light: '#ffffffff' } }));
    }
    const f = u.pathname === '/' ? '/index.html' : u.pathname, body = FILES.get(f);
    if (!body) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Introuvable'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Introuvable'); }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048, perMessageDeflate: false });
wss.on('error', () => {});

const cleanName = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || 'Loup';
function newCode() {
  const A = 'ABCDEFGHJKMNPRSTUVWXYZ';
  let c; do { c = Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join(''); } while (rooms.has(c));
  return c;
}

wss.on('connection', ws => {
  let room = null, me = null;
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  const say = m => ws.send(JSON.stringify(m));
  const enter = (r, p) => {
    room = r; me = p; p.ws = ws; p.gone = 0; p.input = null;
    say({ t: 'joined', me: p.id, token: p.token, code: r.code, lan: lanURL() });
    r.sendState();
    if (r.phase !== 'lobby' && r.phase !== 'final') say(r.roundMsg(p));
    if (r.phase === 'final') say({ t: 'final', winner: 0 });
  };

  let quota = 120, seen = Date.now();
  ws.on('message', raw => {
    // Au plus 60 messages par seconde en moyenne : un joueur en envoie moins de 20.
    const t = Date.now(); quota = Math.min(120, quota + (t - seen) * 0.06); seen = t; if (--quota < 0) return ws.close(1008);
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!me) {
      if (m.t === 'create') {
        if (rooms.size >= 200) return say({ t: 'err', m: 'Trop de parties en cours, réessaie plus tard.' });
        const r = new Room(newCode()); rooms.set(r.code, r);
        enter(r, r.addPlayer({ name: cleanName(m.name), token: crypto.randomUUID(), ws }));
      } else if (m.t === 'join') {
        const r = rooms.get(String(m.code || '').toUpperCase());
        if (!r) return say({ t: 'err', m: 'Aucune partie avec ce code. Vérifie les 4 lettres.', gone: 1 });
        const old = m.token && r.humans().find(p => p.token === m.token);
        if (old) { const prev = old.ws; old.ws = null; if (prev) prev.close(4000); return enter(r, old); }
        if (m.back) return say({ t: 'err', m: 'Tu as été absent trop longtemps. Rejoins à nouveau.', gone: 1 });
        const p = r.addPlayer({ name: cleanName(m.name), token: crypto.randomUUID(), ws });
        if (!p) return say({ t: 'err', m: 'Cette partie est complète (8 joueurs).' });
        enter(r, p);
      }
      return;
    }
    if (me.ws !== ws) return;
    const host = room.host() === me;
    switch (m.t) {
      case 'i': room.input(me, m.a); break;
      case 'b': room.bite(me, Number.isInteger(m.id) ? m.id : 0); break;
      case 'm': room.baa(me); break;
      case 'say': room.chat(me, typeof m.x === 'string' ? m.x.slice(0, 300) : ''); break;
      case 'name': room.rename(me, cleanName(m.name)); break;
      case 'cfg': if (host) room.setCfg(m.cfg); break;
      case 'start': if (host) { const e = room.start(); if (e) say({ t: 'err', m: e }); } break;
      case 'lobby': if (host && room.phase === 'final') room.toLobby(); break;
      case 'leave': { const p = me, r = room; p.ws = null; me = null; room = null; r.removePlayer(p); say({ t: 'left' }); break; }
    }
  });
  ws.on('close', () => { if (me && me.ws === ws) { me.ws = null; me.gone = 0; me.input = null; room.sendState(); } });
});

let last = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  for (const r of rooms.values()) {
    try { r.step(dt); } catch (e) { console.error(`Partie ${r.code} :`, e); r.toLobby(); }
    r.emptyFor = r.humans().length ? 0 : r.emptyFor + dt;
    if (r.emptyFor > 5) rooms.delete(r.code);
  }
}, 25);
setInterval(() => { for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); } }, 6000);

let tries = 0;
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && !process.env.PORT && tries++ < 10) { port++; server.listen(port); } else { console.error(e.message); process.exit(1); }
});
server.on('listening', async () => {
  if (ONLINE) return console.log(`Bêêluff est en ligne sur le port ${port}.`);
  console.log(await QRCode.toString(lanURL(), { type: 'terminal', small: true }));
  console.log(`Bêêluff est prêt.\n\n  Sur les téléphones (même Wi-Fi) : ${lanURL()}\n  Sur cet ordinateur              : http://localhost:${port}\n\nCtrl+C pour arrêter.`);
});
server.listen(port);
