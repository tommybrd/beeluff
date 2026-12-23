// Imite claude.use('room') entre iframes, avec latence, regroupement et limite de 4 Ko.
(() => {
  const peer = Math.random().toString(36).slice(2, 12), LAT = 60; window.__max = 0; window.__sent = 0;
  function mk(name) {
    const bc = new BroadcastChannel('mock-' + name), others = new Map(), hs = new Set(); let me = {}, dirty = false, dead = false, left = [];
    const snap = () => Object.freeze([{ peer, sameTab: true, isMe: true, kind: 'viewer', guest: false, presence: me }, ...others.values()]);
    let q = false; const fire = () => { if (q) return; q = true; setTimeout(() => { q = false; const l = left; left = []; const p = snap(); hs.forEach(h => h({ peers: p, joined: [], left: l, updated: [] })); }, 16); };
    const post = m => setTimeout(() => { if (!dead || m.x) try { bc.postMessage(m); } catch {} }, LAT + Math.random() * 30);
    bc.onmessage = e => { const m = e.data; if (dead) return;
      if (m.hi) post({ peer, p: me }); if (m.x) { const o = others.get(m.peer); if (o) { others.delete(m.peer); left.push(o); fire(); } return; }
      if (m.p) { others.set(m.peer, Object.freeze({ peer: m.peer, sameTab: false, isMe: false, kind: 'viewer', guest: true, presence: Object.freeze(m.p) })); fire(); } };
    const t = setInterval(() => { if (dirty) { dirty = false; window.__sent++; post({ peer, p: me }); } }, 33); post({ hi: 1, peer });
    return { name, connected: () => true, peers: snap,
      presence: async patch => { const n = { ...me }; for (const k in patch) patch[k] === null ? delete n[k] : n[k] = JSON.parse(JSON.stringify(patch[k])); const z = new TextEncoder().encode(JSON.stringify(n)).length; window.__max = Math.max(window.__max, z); if (z > 4096) { window.__over = z; throw { code: 'invalid_argument' }; } me = n; dirty = true; fire(); },
      onPeers: h => { hs.add(h); fire(); return () => hs.delete(h); }, leave: async () => { dead = true; hs.clear(); clearInterval(t); setTimeout(() => bc.postMessage({ x: 1, peer }), 70); } };
  }
  const lobby = mk('lobby'); lobby.join = async n => { await new Promise(r => setTimeout(r, 120)); if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(n)) throw { code: 'invalid_argument' }; return mk(n); };
  window.claude = { use: async n => n === 'room' && !location.search.includes('seul') ? lobby : null };
})();
