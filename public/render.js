'use strict';
// Téléphones plus anciens (avant iOS 16) : rectangle arrondi absent du navigateur.
for (const C of [window.CanvasRenderingContext2D, window.Path2D]) if (C && !C.prototype.roundRect) C.prototype.roundRect = function (x, y, w, h, r) {
  const [a, b, c, d] = (Array.isArray(r) ? (r.length === 4 ? r : [r[0], r[0], r[0], r[0]]) : [r, r, r, r]).map(q => Math.max(0, Math.min(q || 0, w / 2, h / 2)));
  this.moveTo(x + a, y); this.lineTo(x + w - b, y); this.arcTo(x + w, y, x + w, y + b, b); this.lineTo(x + w, y + h - c); this.arcTo(x + w, y + h, x + w - c, y + h, c);
  this.lineTo(x + d, y + h); this.arcTo(x, y + h, x, y + h - d, d); this.lineTo(x, y + a); this.arcTo(x, y, x + a, y, a); this.closePath();
};
const COLORS = ['#e8433f', '#2f7de1', '#f2a900', '#1fa35c', '#a04fd6', '#ff7ab8', '#12a5a5', '#8a5a2b'];
const Draw = (() => {
  const INK = '#2b1b3d', FACE = '#46345a', WOLF = '#7b8496', WOLF2 = '#aeb6c4';
  const T = Math.PI * 2;
  const rng = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const ZONES = ['#e8433f', '#2f7de1', '#ffd23f'];
  const circ = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, T); c.fill(); };
  const oval = (c, x, y, a, b, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, T); c.fill(); };

  // --- Toison mise en cache ---
  const TINTS = [['#fffaf0', '#e4d9e6', '#dccfe0'], ['#6a5880', '#4d3d62', '#85739c'], ['#ffc6da', '#eda3c0', '#f3b3cc']];
  const wool = new Map(); let woolS = 0;
  const BUMPS = [[-26, 2, 15], [-22, -12, 14], [-8, -19, 15], [9, -19, 15], [23, -11, 14], [27, 3, 14], [16, 13, 14], [0, 16, 15], [-16, 13, 14], [0, -2, 24]];
  function woolSprite(s, tint) {
    if (woolS !== s) { wool.clear(); woolS = s; }
    if (wool.has(tint)) return wool.get(tint);
    const [hi, lo, curl] = TINTS[tint], k = document.createElement('canvas'); k.width = Math.ceil(96 * s); k.height = Math.ceil(84 * s);
    const c = k.getContext('2d'); c.scale(s, s); c.translate(48, 42);
    for (const [x, y, r] of BUMPS) circ(c, x, y, r + 2.6, INK);
    for (const [x, y, r] of BUMPS) circ(c, x, y, r, lo);
    c.save(); c.beginPath(); for (const [x, y, r] of BUMPS) { c.moveTo(x + r, y); c.arc(x, y, r, 0, T); } c.clip();
    for (const [x, y, r] of BUMPS) circ(c, x - 2, y - 5, r, hi);
    c.restore();
    c.strokeStyle = curl; c.lineWidth = 2.4; c.lineCap = 'round';
    for (const [x, y] of [[-14, -6], [4, -10], [14, 1], [-3, 5]]) { c.beginPath(); c.arc(x, y, 5, 0.4, 2.7); c.stroke(); }
    wool.set(tint, k); return k;
  }

  function sheepHead(c, blink) {
    c.fillStyle = INK;
    oval(c, -13, -3, 8, 4.5, INK); oval(c, 13, -3, 8, 4.5, INK);
    oval(c, 0, 1, 12.5, 15, INK); oval(c, 0, 1, 10.3, 12.8, FACE);
    circ(c, -5, -11, 6, '#fffaf0'); circ(c, 4, -12, 6.5, '#fffaf0');
    if (blink) { c.strokeStyle = '#fff'; c.lineWidth = 1.8; for (const x of [-4.5, 4.5]) { c.beginPath(); c.moveTo(x - 2.6, 0); c.lineTo(x + 2.6, 0); c.stroke(); } }
    else { circ(c, -4.6, -1, 3.4, '#fff'); circ(c, 4.6, -1, 3.4, '#fff'); circ(c, -4, -0.6, 1.7, INK); circ(c, 4, -0.6, 1.7, INK); }
    oval(c, 0, 9, 4.4, 2.6, '#8d6f9d');
  }
  function wolfHead(c, open) {
    for (const s of [-1, 1]) {
      c.fillStyle = INK; c.beginPath(); c.moveTo(s * 3, -11); c.lineTo(s * 15, -28); c.lineTo(s * 17, -5); c.fill();
      c.fillStyle = WOLF; c.beginPath(); c.moveTo(s * 6, -11); c.lineTo(s * 13.4, -22); c.lineTo(s * 14.4, -7); c.fill();
    }
    oval(c, 0, 0, 17, 15, INK); oval(c, 0, 0, 14.6, 12.6, WOLF);
    oval(c, 0, 9, 11, 9, INK); oval(c, 0, 8.4, 8.8, 7, WOLF2);
    oval(c, 0, 4, 4.2, 3, INK);
    circ(c, -6, -4, 3.7, '#ffd23f'); circ(c, 6, -4, 3.7, '#ffd23f'); circ(c, -5.4, -3.6, 1.7, INK); circ(c, 5.4, -3.6, 1.7, INK);
    if (open) {
      oval(c, 0, 13, 7.5, 5, '#8e1f2f'); c.fillStyle = '#fff';
      for (const x of [-5, -1.7, 1.7, 5]) { c.beginPath(); c.moveTo(x - 1.8, 9.4); c.lineTo(x + 1.8, 9.4); c.lineTo(x, 13.4); c.fill(); }
    } else { c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 8, 4, 0.5, 2.6); c.stroke(); }
  }
  function legs(c, ph, amp, color) {
    c.strokeStyle = color; c.lineWidth = 6.5; c.lineCap = 'round';
    [[-15, 0], [-6, Math.PI], [7, 0.4], [16, Math.PI + 0.4]].forEach(([x, o]) => {
      const s = Math.sin(ph + o) * amp;
      c.beginPath(); c.moveTo(x, 12); c.lineTo(x + s * 5, 27 - Math.max(0, Math.cos(ph + o)) * amp * 4); c.stroke();
    });
  }
  function scarf(c, color) {
    c.fillStyle = INK; c.beginPath(); c.roundRect(-16, 11, 32, 11, 5); c.fill();
    c.fillStyle = color; c.beginPath(); c.roundRect(-14, 13, 28, 7, 3.5); c.fill();
    c.beginPath(); c.moveTo(6, 17); c.lineTo(17, 32); c.lineTo(5, 31); c.closePath(); c.fill();
  }

  // Mouton ou loup croqué : un petit tas d'os. L'écharpe d'un loup reste posée dessus.
  function bones(c, e, time) {
    if (!e.boneT) e.boneT = time;
    const k = Math.min(1, (time - e.boneT) / 0.32), pop = 1 + Math.sin(k * Math.PI) * 0.28, d = Math.cos(e.h) < 0 ? -1 : 1, B = '#fff6df', S = '#e6d6b4';
    const bone = (x, y, a, l, w = 7) => {
      c.save(); c.translate(x, y); c.rotate(a); c.lineCap = 'round';
      for (const [q, col] of [[3, INK], [0, B]]) { c.strokeStyle = col; c.lineWidth = w + q * 1.7; c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke(); for (const s of [-1, 1]) for (const v of [-1, 1]) circ(c, s * (l + 1.5), v * w * 0.52, w * 0.62 + q * 0.85, col); }
      c.restore();
    };
    oval(c, e.x, e.y + 22, 36, 10, 'rgba(43,27,61,.22)');
    c.save(); c.translate(e.x, e.y + (1 - k) * -10); c.scale(d * pop, pop);
    bone(-4, 17, 0.18, 21); bone(-6, 14, -0.42, 19);
    // Côtes
    c.lineCap = 'round'; for (const [w, col] of [[9, INK], [4.6, B]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-27, 3); c.quadraticCurveTo(-10, -7, 8, 1); c.stroke(); for (const x of [-20, -11, -2]) { c.beginPath(); c.moveTo(x, -1); c.quadraticCurveTo(x - 7, 9, x + 1, 16); c.stroke(); } }
    // Crâne
    c.translate(21, 2); c.rotate(0.16);
    if (e.wolf) for (const x of [-9, 5]) { c.fillStyle = B; c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 5, -8); c.lineTo(x - 1, -23); c.lineTo(x + 6, -9); c.closePath(); c.fill(); c.stroke(); }
    oval(c, 0, -2, 17, 14.5, INK); oval(c, 9, 7, 12.5, 9, INK); oval(c, 0, -2, 14, 11.5, B); oval(c, 9, 7, 9.5, 6, B); oval(c, -3, 3, 9, 4, S);
    circ(c, -4, -3, 4.2, INK); circ(c, 7, -3, 4.2, INK); circ(c, 15, 5, 1.8, INK);
    c.strokeStyle = INK; c.lineWidth = 1.8; for (const x of [5, 9, 13]) { c.beginPath(); c.moveTo(x, 8); c.lineTo(x, 12); c.stroke(); }
    c.restore();
    if (e.wolf && e.color) { c.save(); c.translate(e.x, e.y + 11); c.lineCap = 'round'; for (const [w, col] of [[15, INK], [9.5, e.color]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-d * 24, 2); c.quadraticCurveTo(-d * 8, 13, d * 7, 6); c.moveTo(-d * 20, 4); c.lineTo(-d * 26, 17); c.stroke(); } c.restore(); }
  }
  // Touffes de laine qui s'envolent au moment du croc.
  function tufts(c, x, y, k) {
    c.globalAlpha = 1 - k * k; for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.3, r = 14 + (34 + i % 3 * 13) * Math.sqrt(k), px = x + Math.cos(a) * r, py = y - 6 + Math.sin(a) * r * 0.7 + k * k * 22, s = (9 - i % 3 * 1.6) * (1 - k * 0.35); circ(c, px, py, s + 2.2, INK); circ(c, px, py, s, '#fffaf0'); circ(c, px - 2, py - 2, s * 0.5, '#fff'); } c.globalAlpha = 1;
  }

  // e : {x,y,h,st,walk,idle,color?}  mode wolf : loup démasqué
  function sheep(c, e, s, time) {
    const cos = Math.cos(e.h), sin = Math.sin(e.h), st = e.st;
    if (st === 4) return bones(c, e, time);
    e.boneT = 0;
    oval(c, e.x, e.y + 25, 33, 9, 'rgba(43,27,61,.2)');
    c.save(); c.translate(e.x, e.y);
    const spr = woolSprite(s, e.tint || 0);
    const wolf = e.wolf;
    if (st === 3) {
      c.rotate((cos < 0 ? -1 : 1) * 0.12);
      if (wolf) {
        oval(c, 0, 6, 32, 19, INK); oval(c, 0, 5, 29.4, 16.4, WOLF);
        c.strokeStyle = INK; c.lineWidth = 6.5; c.lineCap = 'round';
        for (const x of [-13, -3, 8, 17]) { c.beginPath(); c.moveTo(x, -8); c.lineTo(x + 3, -24); c.stroke(); }
      } else {
        c.strokeStyle = INK; c.lineWidth = 6.5; c.lineCap = 'round';
        for (const x of [-13, -3, 8, 17]) { c.beginPath(); c.moveTo(x, -10); c.lineTo(x + Math.sin(time * 14 + x) * 3, -29); c.stroke(); }
        c.drawImage(spr, -48, -36, 96, 84);
      }
      c.translate((cos < 0 ? -1 : 1) * 32, 8); c.rotate((cos < 0 ? -1 : 1) * 1.5);
      if (wolf) { wolfHead(c, true); scarf(c, e.color); } else sheepHead(c, true);
      c.restore();
      for (let i = 0; i < 3; i++) { const a = time * 4 + i * T / 3; star(c, e.x + Math.cos(a) * 26, e.y - 36 + Math.sin(a) * 7, 6); }
      return;
    }
    const moving = st === 1;
    const bob = moving ? Math.abs(Math.sin(e.walk)) * 3.5 : 0;
    const nap = st === 6;
    const lunge = st === 2;
    if (!nap) legs(c, e.walk, moving || lunge ? 1 : 0, wolf ? '#59617a' : INK);
    const graze = st === 0 && e.idle > 0.55 ? Math.min(1, (e.idle - 0.55) * 4) : 0;
    const hx = cos * 31, hy = sin * 11 - 9 - bob + graze * (18 + Math.sin(time * 9 + e.x) * 1.6) + (nap ? 14 : 0);
    const head = () => {
      c.save(); c.translate(hx, hy); c.rotate(cos * (graze * 0.35 + (moving ? Math.sin(e.walk) * 0.05 : 0)));
      if (wolf || lunge || st === 5) { wolfHead(c, lunge); if (wolf) scarf(c, e.color); } else sheepHead(c, nap);
      c.restore();
    };
    const body = () => {
      if (wolf) {
        const d = cos < 0 ? 1 : -1;
        c.strokeStyle = INK; c.lineWidth = 15; c.lineCap = 'round'; c.beginPath(); c.moveTo(d * 22, 0); c.quadraticCurveTo(d * 40, -4, d * 44, -20); c.stroke();
        c.strokeStyle = WOLF2; c.lineWidth = 10; c.stroke();
        oval(c, 0, -1 - bob, 31, 20, INK); oval(c, 0, -2 - bob, 28.4, 17.4, WOLF);
      } else c.drawImage(spr, -48, -42 - bob + (nap ? 8 : 0), 96, nap ? 78 : 84);
    };
    if (sin < -0.25) { head(); body(); } else { body(); head(); }
    c.restore();
    if (st === 5) { c.font = '900 34px ui-rounded,system-ui,sans-serif'; c.textAlign = 'center'; label(c, '!', e.x + hx, e.y - 46, '#ffd23f'); }
    if (nap) { c.font = '900 18px ui-rounded,system-ui,sans-serif'; c.textAlign = 'center'; label(c, 'z', e.x + hx + 14, e.y - 18 - (time * 14 + e.x) % 16, '#fff'); }
  }
  // Vrai loup : grand, de profil, poil sombre hérissé. m : 0 marche, 1 vise, 2 charge, 3 souffle
  function beast(c, w, time) {
    const d = Math.cos(w.h) < 0 ? -1 : 1, run = w.m === 2, aim = w.m === 1, rest = w.m === 3;
    const ph = w.walk, bob = run ? Math.sin(ph) * 5 : aim ? 9 + Math.sin(time * 40) * 1.2 : rest ? Math.sin(time * 9) * 1.5 : Math.abs(Math.sin(ph)) * 3;
    const FUR = '#3d3350', BELLY = '#5d4f78';
    oval(c, w.x, w.y + 36, 62, 13, 'rgba(43,27,61,.28)');
    c.save(); c.translate(w.x, w.y); c.scale(d, 1);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const amp = aim || rest ? 0 : run ? 20 : 9;
    [[-36, 0], [-24, 2.6], [24, 1.2], [36, 3.8]].forEach(([x, o]) => {
      c.strokeStyle = INK; c.lineWidth = 13; c.beginPath(); c.moveTo(x, 8 + bob); c.lineTo(x + Math.sin(ph + o) * amp + (aim ? 6 : 0), 35); c.stroke();
    });
    c.fillStyle = FUR; c.strokeStyle = INK; c.lineWidth = 4;
    c.save(); c.translate(-48, -4 + bob); c.rotate((run ? 0.1 : 0.55) + Math.sin(time * 6) * 0.12);
    c.beginPath(); c.moveTo(4, -9); c.quadraticCurveTo(-30, -26, -56, -6); c.quadraticCurveTo(-32, 8, 4, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.save(); c.translate(0, bob);
    c.beginPath(); c.moveTo(-54, 4); c.quadraticCurveTo(-52, -24, -26, -24);
    for (let i = 0; i < 5; i++) { const x = -20 + i * 13; c.lineTo(x, -38 - i * 3.4); c.lineTo(x + 7, -25 - i * 2); }
    c.quadraticCurveTo(58, -18, 48, 8); c.quadraticCurveTo(10, 28, -34, 20); c.quadraticCurveTo(-52, 18, -54, 4); c.closePath(); c.fill(); c.stroke();
    oval(c, 2, 13, 32, 7, BELLY);
    // Tête
    c.translate(50, -22 + (aim ? 8 : 0)); c.rotate(aim ? 0.14 : run ? -0.06 : 0);
    c.fillStyle = FUR; c.lineWidth = 4;
    for (const [x, h] of [[-12, -38], [2, -40]]) { c.beginPath(); c.moveTo(x - 9, -12); c.lineTo(x - 5, h); c.lineTo(x + 9, -14); c.closePath(); c.fill(); c.stroke(); }
    const jaw = run ? 13 : aim ? 6 : rest ? 8 : 2;
    c.fillStyle = '#a52a45'; c.beginPath(); c.moveTo(6, 4); c.lineTo(42, 4); c.lineTo(34, 10 + jaw); c.lineTo(4, 14); c.closePath(); c.fill(); c.stroke();
    if (rest) oval(c, 34, 16 + Math.sin(time * 9) * 2, 6, 9, '#ff8fa8');
    c.fillStyle = FUR; c.beginPath(); c.moveTo(-20, 10); c.quadraticCurveTo(-24, -18, 2, -18); c.quadraticCurveTo(18, -16, 26, -8); c.lineTo(48, -4); c.quadraticCurveTo(52, 4, 44, 6); c.lineTo(10, 6); c.quadraticCurveTo(0, 18, -20, 10); c.closePath(); c.fill(); c.stroke();
    oval(c, 48, -3, 5.5, 4.5, INK);
    c.fillStyle = '#fff'; for (const x of [16, 25, 34, 42]) { c.beginPath(); c.moveTo(x - 3.4, 6); c.lineTo(x + 3.4, 6); c.lineTo(x, 13); c.fill(); }
    if (rest) { c.strokeStyle = '#ff8a1f'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, -7); c.lineTo(14, -5); c.stroke(); }
    else { c.fillStyle = '#ff8a1f'; c.beginPath(); c.moveTo(2, -11); c.lineTo(17, -5); c.lineTo(6, -2); c.closePath(); c.fill(); circ(c, 9, -5.5, 2, INK); }
    c.restore(); c.restore();
  }
  // Bande rouge au sol : là où le loup va charger.
  function lane(c, w, time) {
    c.save(); c.translate(w.x, w.y + 12); c.rotate(w.h);
    c.globalAlpha = 0.34 + Math.sin(time * 18) * 0.12; c.fillStyle = '#ff2f3d'; c.beginPath(); c.roundRect(20, -48, 340, 96, 30); c.fill();
    c.globalAlpha = 0.95; c.strokeStyle = '#fff'; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < 3; i++) { const x = 110 + i * 85 + (time * 90) % 30; c.beginPath(); c.moveTo(x, -20); c.lineTo(x + 22, 0); c.lineTo(x, 20); c.stroke(); }
    c.restore();
  }
  function warn(c, x, y, time) {
    const r = 34 + Math.sin(time * 12) * 5;
    circ(c, x, y, r + 5, '#fff'); circ(c, x, y, r, '#e8433f');
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - 5, y - 20, 10, 25, 5); c.fill(); circ(c, x, y + 15, 5.5, '#fff');
  }
  function star(c, x, y, r) {
    c.fillStyle = '#ffd23f'; c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath(); c.fill(); c.stroke();
  }
  function label(c, t, x, y, col) { c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = INK; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }

  function crow(c, x, y, color, name, time) {
    oval(c, x, y + 40, 16, 5, 'rgba(43,27,61,.18)');
    const f = Math.sin(time * 11) * 13;
    c.fillStyle = INK;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * 5, y - 4); c.quadraticCurveTo(x + s * 20, y - 14 - f, x + s * 34, y - f); c.quadraticCurveTo(x + s * 20, y + 2, x + s * 5, y + 6); c.fill(); }
    circ(c, x, y, 12, INK); circ(c, x, y - 9, 9, INK); circ(c, x - 3, y - 11, 2.6, '#fff'); circ(c, x + 3, y - 11, 2.6, '#fff');
    c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(x - 4, y - 7); c.lineTo(x + 4, y - 7); c.lineTo(x, y + 1); c.fill();
    c.fillStyle = color; c.fillRect(x - 9, y + 1, 18, 5);
    c.font = '800 17px ui-rounded,system-ui,sans-serif'; c.textAlign = 'center'; label(c, name, x, y - 28, '#fff');
  }

  // --- Décor, dessiné une seule fois par manche ---
  const BARN = { pre: ['#c4473f', '#5b3049'], foret: ['#a8653a', '#3f5a3c'], nuit: ['#5a4a86', '#2f2850'], hiver: ['#b5523f', '#eef5fc'], sec: ['#d9824a', '#7a3f35'], mer: ['#f4f1e6', '#2f7de1'], fete: ['#ffd23f', '#e8433f'] };
  function field(cw, ch, view, r) {
    const W = r.W, H = r.H, dark = !!r.dark, deco = r.deco || 'grass';
    const k = document.createElement('canvas'); k.width = cw; k.height = ch;
    const c = k.getContext('2d'), [g, d, l, fence] = r.look, R = rng(r.seed || 7);
    c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    c.setTransform(view.s, 0, 0, view.s, view.x, view.y);
    const x0 = -view.x / view.s - 40, y0 = -view.y / view.s - 40, ww = cw / view.s + 80, hh = ch / view.s + 80;
    const any = () => [x0 + R() * ww, y0 + R() * hh], many = (n, f) => { for (let i = 0; i < n; i++) { const [x, y] = any(); f(x, y, i); } };
    const line = (...p) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (deco === 'wood') {
      for (let y = Math.floor(y0 / 54) * 54, n = 0; y < y0 + hh; y += 54, n++) {
        c.fillStyle = [g, d, l][n % 3]; c.fillRect(x0, y, ww, 54); c.strokeStyle = 'rgba(43,27,61,.28)'; c.lineWidth = 3; line([x0, y], [x0 + ww, y]);
        for (let x = x0 + (n % 2) * 130; x < x0 + ww; x += 260) { line([x, y], [x, y + 54]); circ(c, x + 12, y + 14, 3, 'rgba(43,27,61,.35)'); circ(c, x + 12, y + 40, 3, 'rgba(43,27,61,.35)'); }
      }
    } else if (deco === 'floor') {
      const q = 90; for (let y = Math.floor(y0 / q) * q; y < y0 + hh; y += q) for (let x = Math.floor(x0 / q) * q; x < x0 + ww; x += q) { c.fillStyle = (Math.round(x / q) + Math.round(y / q)) % 2 ? d : l; c.fillRect(x, y, q, q); }
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 6; for (const q of [170, 330]) { c.beginPath(); c.arc(410, 590, q, 0, T); c.stroke(); }
    } else {
      many(34, (x, y, i) => oval(c, x, y, 60 + R() * 130, 22 + R() * 40, i % 2 ? d : l));
      if (deco === 'sand') { c.lineWidth = 3.5; many(70, (x, y, i) => { c.strokeStyle = i % 2 ? d : l; c.beginPath(); c.moveTo(x - 24, y); c.quadraticCurveTo(x - 12, y - 9, x, y); c.quadraticCurveTo(x + 12, y + 9, x + 24, y); c.stroke(); }); many(60, (x, y) => circ(c, x, y, 2.5, d)); }
      else if (deco === 'snow') { many(90, (x, y, i) => circ(c, x, y, 3 + R() * 4, i % 3 ? '#fff' : d)); c.lineWidth = 3; many(16, (x, y) => { c.strokeStyle = d; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(x + i * 15, y + (i % 2) * 10, 4, 5.5, 0, 0, T); c.stroke(); } }); }
      else if (deco === 'ice') { c.lineWidth = 5; many(26, (x, y) => { c.strokeStyle = 'rgba(255,255,255,.75)'; line([x, y], [x + 34, y - 26]); line([x + 16, y + 6], [x + 34, y - 8]); }); c.lineWidth = 2.5; many(9, (x, y) => { c.strokeStyle = d; line([x, y], [x + 30, y + 14], [x + 44, y + 48], [x + 88, y + 58]); line([x + 30, y + 14], [x + 66, y - 6]); }); }
      else {
        c.lineWidth = 3.4; many(150, (x, y, i) => { c.strokeStyle = i % 3 ? d : l; line([x - 6, y - 7], [x - 2, y]); line([x, y - 11], [x, y]); line([x + 6, y - 7], [x + 2, y]); });
        if (deco === 'leaf') many(80, (x, y, i) => { c.save(); c.translate(x, y); c.rotate(R() * 6); oval(c, 0, 0, 9, 4.5, ['#c4473f', '#e8a13a', '#7a5a2b', '#dfc04a'][i % 4]); c.restore(); });
        if (deco === 'flower') many(70, (x, y, i) => { for (let j = 0; j < 5; j++) circ(c, x + Math.cos(j * 1.257) * 5, y + Math.sin(j * 1.257) * 5, 4, ['#fffaf0', '#ff9ec4', '#ffd23f', '#b48cf0'][i % 4]); circ(c, x, y, 3.2, i % 4 === 2 ? '#e8a13a' : '#ffd23f'); });
      }
    }
    if (r.flow) {
      const { y0: a, y1: b } = r.flow; c.fillStyle = d; c.fillRect(x0, a - 14, ww, b - a + 28); c.fillStyle = '#4fb0da'; c.fillRect(x0, a, ww, b - a); c.fillStyle = '#6fc4e8'; c.fillRect(x0, a + 16, ww, (b - a) * 0.36);
    }
    for (const m of r.mud || []) {
      const snow = m.k === 'snow', a = snow ? '#ffffff' : dark ? '#3a3f4a' : '#8a6a45', b = snow ? '#e3ecf6' : '#75572f';
      oval(c, m.x, m.y, m.r + 8, m.r * 0.94, b); oval(c, m.x, m.y - 5, m.r - 4, m.r * 0.82, a);
      c.strokeStyle = b; c.lineWidth = 5; for (const q of [0.62, 0.36]) { c.beginPath(); c.ellipse(m.x, m.y - 4, m.r * q, m.r * q * 0.78, 0, 0.3, 4.9); c.stroke(); }
    }
    (r.portals || []).forEach((p, i) => p.forEach(([x, y]) => {
      const col = ['#ff7ab8', '#ffd23f', '#5bd0ff'][i % 3]; oval(c, x, y, 50, 37, INK); oval(c, x, y, 45, 32, col); oval(c, x, y + 2, 34, 23, '#2a1626'); oval(c, x, y + 8, 26, 14, '#150a18');
      for (let j = 0; j < 7; j++) { const a = j * 0.9; circ(c, x + Math.cos(a) * 45, y + Math.sin(a) * 32, 6, '#fffaf0'); }
    }));
    for (const z of r.zones || []) {
      if (r.shelter) {
        circ(c, z.x + 5, z.y + 9, z.r, 'rgba(43,27,61,.25)'); circ(c, z.x, z.y, z.r + 4, INK);
        for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fffaf0' : ZONES[z.c]; c.beginPath(); c.moveTo(z.x, z.y); c.arc(z.x, z.y, z.r, i * T / 12, (i + 1) * T / 12); c.fill(); }
        c.globalAlpha = 0.42; circ(c, z.x, z.y, z.r - 14, g); c.globalAlpha = 1; circ(c, z.x, z.y, 11, INK); circ(c, z.x, z.y, 7, '#ffd23f');
        continue;
      }
      c.globalAlpha = 0.5; circ(c, z.x, z.y, z.r, ZONES[z.c]); c.globalAlpha = 1;
      c.strokeStyle = INK; c.lineWidth = 9; c.beginPath(); c.arc(z.x, z.y, z.r, 0, T); c.stroke();
      c.strokeStyle = ZONES[z.c]; c.lineWidth = 5; c.setLineDash([26, 12]); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(43,27,61,.3)'; shape(c, z.c, z.x, z.y, 44);
    }
    for (const p of r.patches || []) {
      oval(c, p.x, p.y + 9, 68, 45, 'rgba(43,27,61,.18)'); oval(c, p.x, p.y + 6, 66, 44, '#5fae3c'); oval(c, p.x - 4, p.y, 54, 32, '#6dbd48');
      for (let i = 0; i < 20; i++) {
        const a = R() * T, q = Math.sqrt(R()), x = p.x + Math.cos(a) * q * 56, y = p.y + 6 + Math.sin(a) * q * 35;
        for (let j = 0; j < 3; j++) circ(c, x + Math.cos(j * 2.1 - 1.57) * 4.6, y + Math.sin(j * 2.1 - 1.57) * 4.6, 4.4, i % 4 ? '#3f8f2c' : '#fff');
      }
    }
    for (const L of r.lights || []) { c.globalAlpha = 0.3; circ(c, L.x, L.y, L.r, '#ffe58a'); circ(c, L.x, L.y, L.r * 0.6, '#ffe58a'); c.globalAlpha = 1; }
    // Lumière douce : plus clair en haut à gauche, plus dense sur les bords.
    let gr = c.createRadialGradient(W * 0.32, H * 0.25, 60, W * 0.5, H * 0.5, H * 0.78); gr.addColorStop(0, dark ? 'rgba(190,200,255,.12)' : 'rgba(255,246,205,.3)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(43,27,61,.26)');
    c.fillStyle = gr; c.fillRect(-20, 60, W + 40, H - 46);
    // Hors du champ : zone des commandes, légèrement assombrie
    c.fillStyle = 'rgba(43,27,61,.2)';
    c.fillRect(x0, y0, ww, 60 - y0); c.fillRect(x0, H + 14, ww, hh);
    c.fillRect(x0, 60, -12 - x0, H - 46); c.fillRect(W + 12, 60, ww, H - 46);
    // Clôture et bergerie
    c.fillStyle = fence; c.strokeStyle = INK; c.lineWidth = 2.5;
    for (const x of [-20, W + 12]) { c.fillRect(x, 48, 8, H - 20); c.strokeRect(x, 48, 8, H - 20); }
    for (const y of [48, 64, H + 6, H + 22]) { c.fillRect(-20, y, W + 40, 7); c.strokeRect(-20, y, W + 40, 7); }
    for (let x = -22; x < W + 30; x += 60.6) for (const y of [34, H - 8]) { c.beginPath(); c.roundRect(x, y, 12, 48, 4); c.fill(); c.stroke(); }
    if (r.pack === 'fete') for (let i = 0; i < 27; i++) { c.fillStyle = ['#e8433f', '#ffd23f', '#2f7de1', '#1fa35c'][i % 4]; const x = -8 + i * 31; c.beginPath(); c.moveTo(x, 70); c.lineTo(x + 24, 70); c.lineTo(x + 12, 96); c.fill(); }
    const [wall, roof] = BARN[r.pack] || BARN.pre; c.save(); c.translate(r.gate.x - 800, 0);
    c.fillStyle = wall; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.rect(705, 18, 190, 72); c.fill(); c.stroke();
    c.fillStyle = roof; c.beginPath(); c.moveTo(682, 26); c.lineTo(730, -44); c.lineTo(870, -44); c.lineTo(918, 26); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#2a1626'; c.beginPath(); c.roundRect(762, 34, 76, 56, [30, 30, 0, 0]); c.fill(); c.restore();
    // Pancarte en bois avec le nom du monde, à gauche de la bergerie.
    if (r.name) {
      const t = (r.icon || '') + ' ' + r.name; let z = 30; const font = () => { c.font = '900 ' + z + 'px ui-rounded,system-ui,sans-serif'; return c.measureText(t).width; }; let tw = font(); while (tw > 236 && z > 20) { z--; tw = font(); }
      const bw = tw + 34, bx = -14; c.strokeStyle = INK; c.lineWidth = 4; c.fillStyle = '#8a5a3a'; for (const q of [24, bw - 36]) { c.beginPath(); c.roundRect(bx + q, 38, 11, 34, 3); c.fill(); c.stroke(); }
      c.fillStyle = '#d9a566'; c.beginPath(); c.roundRect(bx, -6, bw, 50, 9); c.fill(); c.stroke(); c.strokeStyle = '#bd8648'; c.lineWidth = 2.5; line([bx + 10, 6], [bx + bw - 12, 6]); line([bx + 10, 35], [bx + bw - 12, 35]);
      c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, bx + 17, 20); c.textBaseline = 'alphabetic';
    }
    for (const o of r.obstacles || []) {
      if (o.k === 'hay') {
        oval(c, o.x, o.y + o.r * 0.12, o.r + 5, o.r * 0.95, 'rgba(43,27,61,.22)');
        circ(c, o.x, o.y, o.r, INK); circ(c, o.x, o.y, o.r - 4, '#f0c04c'); circ(c, o.x - 4, o.y - 7, o.r - 14, '#f9d571');
        c.strokeStyle = '#d39f2c'; c.lineWidth = 4;
        for (let q = o.r - 18; q > 6; q -= 13) { const a = R() * 6; c.beginPath(); c.arc(o.x - 3, o.y - 5, q, a, a + 4.4); c.stroke(); }
      } else if (o.k === 'rock') {
        const a = dark ? '#6a6f92' : r.pack === 'sec' ? '#b5674a' : '#9aa3b5', b = dark ? '#868bb0' : r.pack === 'sec' ? '#d08763' : '#bcc4d3';
        oval(c, o.x, o.y + o.r * 0.2, o.r + 7, o.r * 0.9, 'rgba(43,27,61,.24)');
        const poly = (q, f) => { c.fillStyle = f; c.beginPath(); [[-0.95, 0.35], [-0.8, -0.45], [-0.2, -0.95], [0.5, -0.85], [0.96, -0.15], [0.8, 0.6], [0.1, 0.92], [-0.6, 0.8]].forEach(([x, y], i) => i ? c.lineTo(o.x + x * q, o.y + y * q) : c.moveTo(o.x + x * q, o.y + y * q)); c.closePath(); c.fill(); };
        c.lineWidth = 7; c.strokeStyle = INK; poly(o.r, a); c.stroke(); poly(o.r - 1, a); c.save(); c.translate(-o.r * 0.12, -o.r * 0.16); poly(o.r * 0.66, b); c.restore();
      } else if (o.k === 'barrel') {
        circ(c, o.x + 3, o.y + 7, o.r + 3, 'rgba(43,27,61,.25)'); circ(c, o.x, o.y, o.r, INK); circ(c, o.x, o.y, o.r - 4, '#8a5a3a'); circ(c, o.x, o.y, o.r - 10, '#c98f5a');
        c.strokeStyle = '#a06f42'; c.lineWidth = 3; for (const q of [-12, 0, 12]) line([o.x + q, o.y - 19], [o.x + q, o.y + 19]);
      } else oval(c, o.x, o.y + 24, 56, 18, 'rgba(43,27,61,.22)');
    }
    return k;
  }
  // Décors hauts : triés avec les moutons, qui passent devant ou derrière.
  function tall(c, o, r, time) {
    const { x, y } = o, dark = r.dark, sway = Math.sin(time * 1.6 + x) * 2.5;
    const trunk = (w, h, col) => { c.fillStyle = INK; c.beginPath(); c.roundRect(x - w - 4, y + 30 - h, w * 2 + 8, h, 8); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x - w, y + 30 - h, w * 2, h - 4, 6); c.fill(); };
    if (o.k === 'pine') {
      trunk(9, 40, '#7a5234'); const a = dark ? '#27484a' : r.pack === 'hiver' ? '#4f8a78' : '#2f7a4c';
      for (const [q, h, w] of [[8, 46, 50], [-26, 44, 41], [-58, 44, 30]]) {
        c.fillStyle = a; c.strokeStyle = INK; c.lineWidth = 4.5; c.lineJoin = 'round'; const s = sway * (8 - q) / 60; c.beginPath(); c.moveTo(x + s, y + q - h - 14); c.lineTo(x + w + s, y + q); c.quadraticCurveTo(x + s, y + q + 13, x - w + s, y + q); c.closePath(); c.fill(); c.stroke();
        if (r.pack === 'hiver') { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x + s, y + q - h - 10); c.lineTo(x + w * 0.5 + s, y + q - h * 0.5); c.quadraticCurveTo(x + s, y + q - h * 0.3, x - w * 0.5 + s, y + q - h * 0.5); c.fill(); }
      }
    } else if (o.k === 'palm') {
      c.strokeStyle = INK; c.lineCap = 'round'; c.lineWidth = 25; c.beginPath(); c.moveTo(x, y + 24); c.quadraticCurveTo(x + 14, y - 30, x + 4 + sway, y - 78); c.stroke(); c.strokeStyle = '#b98252'; c.lineWidth = 17; c.stroke();
      for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.45 + (i > 3 ? 0.35 : 0), ex = x + 4 + sway * 2 + Math.cos(a) * 66, ey = y - 80 + Math.sin(a) * 34 + 20; c.strokeStyle = INK; c.lineWidth = 19; c.beginPath(); c.moveTo(x + 4 + sway, y - 80); c.quadraticCurveTo((x + ex) / 2, ey - 34, ex, ey); c.stroke(); c.strokeStyle = i % 2 ? '#3f9f5a' : '#57b86c'; c.lineWidth = 12; c.stroke(); }
      circ(c, x - 4 + sway, y - 70, 9, INK); circ(c, x - 4 + sway, y - 70, 6.5, '#8a5a3a'); circ(c, x + 12 + sway, y - 68, 9, INK); circ(c, x + 12 + sway, y - 68, 6.5, '#8a5a3a');
    } else if (o.k === 'cactus') {
      c.lineCap = 'round'; c.lineJoin = 'round'; const p = () => { c.beginPath(); c.moveTo(x, y + 20); c.lineTo(x, y - 56); c.moveTo(x, y - 8); c.lineTo(x - 28, y - 8); c.lineTo(x - 28, y - 34); c.moveTo(x, y - 20); c.lineTo(x + 28, y - 20); c.lineTo(x + 28, y - 48); c.stroke(); };
      c.strokeStyle = INK; c.lineWidth = 30; p(); c.strokeStyle = '#4c9a5a'; c.lineWidth = 21; p(); c.strokeStyle = '#6cb878'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 4, y + 12); c.lineTo(x - 4, y - 54); c.stroke(); circ(c, x, y - 70, 8, '#ff7ab8'); circ(c, x, y - 70, 3.5, '#ffd23f');
    } else if (o.k === 'shroom') {
      trunk(14, 62, '#fff3dc'); c.fillStyle = '#e8433f'; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x - 56, y - 26); c.quadraticCurveTo(x - 50, y - 86, x, y - 88); c.quadraticCurveTo(x + 50, y - 86, x + 56, y - 26); c.quadraticCurveTo(x, y - 10, x - 56, y - 26); c.fill(); c.stroke();
      for (const [a, b, q] of [[-26, -52, 10], [6, -68, 11], [32, -44, 8], [2, -38, 7]]) circ(c, x + a, y + b, q, '#fffaf0');
    } else {
      trunk(10, 70, '#8a5a3a'); const fall = r.deco === 'leaf' && r.fall, A = dark ? '#2f4f5e' : fall ? '#d2643a' : '#4c9a43', B = dark ? '#3c6070' : fall ? '#e98a4a' : '#6cb75a';
      const Q = [[-30, -62, 30], [28, -60, 32], [0, -88, 36], [0, -56, 30]]; for (const b of Q) circ(c, x + b[0] + sway, y + b[1], b[2] + 4, INK); for (const b of Q) circ(c, x + b[0] + sway, y + b[1], b[2], A); circ(c, x - 10 + sway, y - 92, 18, B);
      if (fall) for (const [a, b] of [[-26, -56], [20, -72], [2, -46], [34, -48]]) circ(c, x + a + sway, y + b, 6, '#e8433f');
    }
  }
  // Air ambiant : la position de chaque particule ne dépend que du temps.
  function air(c, r, time, rain) {
    const kind = rain ? 'rain' : r.air; if (!kind) return; const n = { rain: 90, blizzard: 90, sand: 45, fly: 34, confetti: 46 }[kind] || 36, W = r.W, H = r.H;
    for (let i = 0; i < n; i++) {
      const a = (i * 0.6180339) % 1, b = (i * 0.7548776) % 1, q = 0.6 + ((i * 0.37) % 1) * 0.8, wrap = (v, m) => ((v % m) + m) % m;
      if (kind === 'rain') { const x = wrap(a * W - time * 160 * q, W), y = 90 + wrap(b * H + time * 900 * q, H - 90); c.strokeStyle = 'rgba(215,235,255,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6, y + 28); c.stroke(); }
      else if (kind === 'snow' || kind === 'blizzard') { const f = kind === 'snow' ? 45 : 260; circ(c, wrap(a * W + time * (kind === 'snow' ? 12 : 330) * q + Math.sin(time + i) * 14, W), 90 + wrap(b * H + time * f * q, H - 90), 2.5 + q * 2.6, 'rgba(255,255,255,.85)'); }
      else if (kind === 'fly') { const p = 0.5 + Math.sin(time * 2.4 + i * 1.9) * 0.5; c.globalAlpha = p; const x = a * W + Math.sin(time * 0.6 + i) * 34, y = 120 + b * (H - 170) + Math.cos(time * 0.5 + i * 2) * 26; circ(c, x, y, 10, 'rgba(255,236,130,.3)'); circ(c, x, y, 3.6, '#fff2a0'); c.globalAlpha = 1; }
      else if (kind === 'sand') { const x = wrap(a * W + time * 340 * q, W), y = 110 + b * (H - 140); c.strokeStyle = 'rgba(255,244,214,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(Math.min(W, x + 34 * q), y); c.stroke(); }
      else if (kind === 'bubble') { const u = wrap(b + time * 0.12 * q, 1); c.globalAlpha = 0.5 * (1 - u); c.strokeStyle = '#eaf5c8'; c.lineWidth = 2.5; c.beginPath(); c.arc(a * W, 120 + ((i * 0.43) % 1) * (H - 200) - u * 50, 3 + u * 8, 0, T); c.stroke(); c.globalAlpha = 1; }
      else { const x = wrap(a * W + time * 26 * q + Math.sin(time * 1.5 + i) * 26, W), y = 90 + wrap(b * H + time * 58 * q, H - 90), col = kind === 'leaf' ? ['#c4473f', '#e8a13a', '#dfc04a'] : kind === 'petal' ? ['#fffaf0', '#ffc6da', '#fff1b8'] : ['#e8433f', '#ffd23f', '#2f7de1', '#1fa35c']; c.save(); c.translate(x, y); c.rotate(time * 2 * q + i); c.scale(1, Math.cos(time * 3 + i)); c.fillStyle = col[i % col.length]; if (kind === 'confetti') c.fillRect(-5, -3, 10, 6); else { c.beginPath(); c.ellipse(0, 0, 8, 4, 0, 0, T); c.fill(); } c.restore(); }
    }
  }
  function stream(c, r, time) {
    const { y0, y1 } = r.flow; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 14; i++) { const y = y0 + 18 + (i * 0.618 % 1) * (y1 - y0 - 34), x = (i * 137 + time * (60 + i % 3 * 18)) % (r.W + 80) - 40; c.beginPath(); c.moveTo(x - 24, y); c.quadraticCurveTo(x - 12, y - 6, x, y); c.quadraticCurveTo(x + 12, y + 6, x + 24, y); c.stroke(); }
  }
  function tide(c, r, b, time) {
    const [x0, y0, x1, y1] = b, W = r.W, H = r.H, e = 22; c.fillStyle = r.shrink.c;
    const w = Math.sin(time * 2) * 5; c.globalAlpha = 0.88; c.beginPath(); c.rect(-12, 70, W + 24, H - 56); c.roundRect(x0 - e - w - 14, Math.min(y0, 1e4) - 34 - (y0 > 110 ? w : 0), x1 - x0 + 2 * (e + w + 14), y1 - y0 + 62 + (y0 > 110 ? 2 : 1) * w, 36); c.fill('evenodd');
    c.globalAlpha = 0.8; c.strokeStyle = '#fffaf0'; c.lineWidth = 6; c.save(); c.beginPath(); c.rect(-12, 74, W + 24, H - 62); c.clip(); c.beginPath(); c.roundRect(x0 - e - w - 14, y0 - 34 - (y0 > 110 ? w : 0), x1 - x0 + 2 * (e + w + 14), y1 - y0 + 62 + (y0 > 110 ? 2 : 1) * w, 36); c.stroke(); c.restore(); c.globalAlpha = 1;
  }
  function lamp(c, x, y, time) {
    c.globalAlpha = 0.34; circ(c, x, y, 125, '#fff3a8'); c.globalAlpha = 0.3; circ(c, x, y, 88, '#fffbe0'); c.globalAlpha = 0.9; c.strokeStyle = '#fff7c9'; c.lineWidth = 6; c.setLineDash([28, 14]); c.lineDashOffset = -time * 40; c.beginPath(); c.arc(x, y, 125, 0, T); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  }
  function falling(c, x, y, k, kind) {
    c.globalAlpha = 0.25 + k * 0.3; oval(c, x, y + 8, 56 * (0.45 + k * 0.55), 36 * (0.45 + k * 0.55), INK); c.globalAlpha = 0.9; c.strokeStyle = '#e8433f'; c.lineWidth = 4; c.beginPath(); c.ellipse(x, y + 8, 56, 36, 0, 0, T); c.stroke(); c.globalAlpha = 1;
    if (k > 0.55) { const q = (k - 0.55) / 0.45, h = y - (1 - q * q) * 520, col = { apple: '#e8433f', snow: '#ffffff', coco: '#8a5a3a' }[kind]; circ(c, x, h, 21, INK); circ(c, x, h, 17, col); circ(c, x - 6, h - 6, 5, 'rgba(255,255,255,.55)'); if (kind === 'apple') { c.fillStyle = '#4c9a43'; c.beginPath(); c.ellipse(x + 8, h - 21, 9, 4.5, -0.5, 0, T); c.fill(); } }
  }
  // Objet à ramasser : une bulle qui flotte, avec le symbole du pouvoir.
  function item(c, x, y, icon, time) {
    const b = Math.sin(time * 3.2 + x) * 4; oval(c, x, y + 24, 19, 6, 'rgba(43,27,61,.25)');
    c.globalAlpha = 0.35 + Math.sin(time * 5) * 0.1; circ(c, x, y - 4 + b, 37, '#fff6b0'); c.globalAlpha = 1;
    circ(c, x, y - 4 + b, 27, INK); circ(c, x, y - 4 + b, 23.5, '#fffaf0'); circ(c, x, y - 1 + b, 20, '#ffe58a');
    c.font = '27px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(icon, x, y - 2 + b); c.textBaseline = 'alphabetic';
    circ(c, x - 10, y - 15 + b, 4, 'rgba(255,255,255,.9)');
  }
  // Pouvoir en cours autour de ton mouton (ton écran seulement) : l'arc se vide avec le temps.
  function aura(c, x, y, k, kind, time) {
    c.lineCap = 'round'; for (const [w, col] of [[11, INK], [6, '#ffd23f']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, 53, -Math.PI / 2, -Math.PI / 2 + T * Math.max(0.01, k)); c.stroke(); }
    if (kind === 'bouclier') { c.globalAlpha = 0.3 + Math.sin(time * 6) * 0.08; circ(c, x, y, 47, '#9fe0ff'); c.globalAlpha = 1; }
    if (kind === 'turbo') { c.strokeStyle = '#fff'; c.lineWidth = 4; for (let i = 0; i < 3; i++) { const q = (time * 3 + i / 3) % 1; c.globalAlpha = 1 - q; c.beginPath(); c.arc(x, y + 24, 14 + q * 26, 0.3, 2.8); c.stroke(); } c.globalAlpha = 1; }
  }
  function scent(c, x, y, a, time) {
    const r = 76 + Math.sin(time * 9) * 5; c.save(); c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); c.rotate(a); c.lineJoin = 'round'; c.beginPath(); c.moveTo(20, 0); c.lineTo(-12, -16); c.lineTo(-4, 0); c.lineTo(-12, 16); c.closePath(); c.strokeStyle = INK; c.lineWidth = 9; c.stroke(); c.fillStyle = '#ff7ab8'; c.fill(); c.restore();
  }
  function gold(c, x, y, time) {
    const p = 1 + Math.sin(time * 5) * 0.08; c.globalAlpha = 0.35; circ(c, x, y, 52 * p, '#fff2a0'); c.globalAlpha = 1; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + 4); c.quadraticCurveTo(x + 4, y + 20, x - 6, y + 30); c.stroke();
    for (const [q, col] of [[14.5, INK], [11.5, '#ffd23f']]) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; circ(c, x + Math.cos(a) * 12 * p, y + Math.sin(a) * 12 * p, q, col); }
    for (let i = 0; i < 4; i++) { const a = time * 1.4 + i * 1.57; star(c, x + Math.cos(a) * 42, y + Math.sin(a) * 30, 6); }
  }
  function dog(c, w, time) {
    const d = Math.cos(w.h) < 0 ? -1 : 1, b = w.bark ? Math.abs(Math.sin(time * 16)) * 7 : 0, ph = w.bark ? 0 : time * 13, F = '#c98f5a', L = '#fff3dc';
    oval(c, w.x, w.y + 25, 36, 9, 'rgba(43,27,61,.22)'); c.save(); c.translate(w.x, w.y - b); c.scale(d, 1); c.lineCap = 'round'; c.strokeStyle = INK;
    [[-18, 0], [-9, 3], [13, 1.4], [21, 4.4]].forEach(([x, o]) => { c.lineWidth = 9; c.beginPath(); c.moveTo(x, 6); c.lineTo(x + Math.sin(ph + o) * 7, 23 + b); c.stroke(); });
    c.lineWidth = 12; c.beginPath(); c.moveTo(-24, -6); c.quadraticCurveTo(-42, -14, -38 + Math.sin(time * 14) * 5, -32); c.stroke(); c.strokeStyle = L; c.lineWidth = 6; c.stroke();
    oval(c, 0, -1, 30, 17, INK); oval(c, 0, -2, 27, 14, F); oval(c, 6, 5, 16, 6, L);
    c.translate(28, -17); oval(c, 0, 0, 17, 15.5, INK); oval(c, 0, 0, 14, 12.5, F); oval(c, 13, 5, 11.5, 8.5, INK); oval(c, 12.5, 5, 9, 6, L); circ(c, 21, 2, 4, INK); circ(c, 5, -3, 2.8, INK); oval(c, -9, 3, 7.5, 13, INK); oval(c, -9, 3, 5, 10, '#8a5a3a');
    if (w.bark) { c.fillStyle = '#a52a45'; c.beginPath(); c.ellipse(14, 13, 7, 5, 0, 0, T); c.fill(); }
    c.fillStyle = '#e8433f'; c.fillRect(-10, 13, 18, 5); c.restore();
    if (w.bark) { c.font = '900 30px ui-rounded,system-ui,sans-serif'; c.textAlign = 'center'; label(c, 'Ouaf !', w.x + d * 20, w.y - 58 - b, '#ffd23f'); }
  }
  // Cible du croc : visible seulement sur ton écran.
  function target(c, x, y, color, ready, time) {
    c.save(); c.translate(x, y + 4); c.rotate(time * 1.6); c.globalAlpha = ready ? 1 : 0.4; c.lineCap = 'round';
    for (const [w, col] of [[11, INK], [6, ready ? '#fff' : '#cfc6d8']]) { c.strokeStyle = col; c.lineWidth = w; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, 47 - Math.sin(time * 7) * 2.5, i * 1.571 + 0.35, i * 1.571 + 1.22); c.stroke(); } }
    c.restore(); c.globalAlpha = ready ? 1 : 0.4;
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round'; for (const q of [-11, 11]) { c.beginPath(); c.moveTo(x + q - 8, y - 62); c.lineTo(x + q + 8, y - 62); c.lineTo(x + q, y - 42); c.closePath(); c.stroke(); c.fill(); } c.globalAlpha = 1;
  }
  function shape(c, k, x, y, r) {
    c.beginPath();
    if (k === 0) c.arc(x, y, r * 0.9, 0, T);
    else if (k === 1) { c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.75); c.lineTo(x - r, y + r * 0.75); }
    else c.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
    c.closePath(); c.fill();
  }
  function sky(c, w, h) {
    c.fillStyle = '#84c8e0'; c.fillRect(0, 0, w, h);
    oval(c, w * 0.8, h * 0.66, w * 0.75, h * 0.24, '#6fb24a'); oval(c, w * 0.15, h * 0.74, w * 0.85, h * 0.26, '#8fcf5b');
    c.fillStyle = '#8fcf5b'; c.fillRect(0, h * 0.76, w, h * 0.24);
  }
  return { item, aura, scent, tufts, beast, lane, warn, sheep, crow, field, tall, air, stream, tide, lamp, falling, gold, dog, target, label, shape, sky, circ, star, ZONES, INK };
})();
