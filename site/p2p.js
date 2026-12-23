'use strict';
// Réseau de la version GitHub Pages : pas de serveur de jeu. Le téléphone qui crée la partie est relié
// directement à chacun des autres (WebRTC). PeerJS sert seulement à les mettre en relation avec le code.
// L'objet window.P2P imite la capacité « room » des pages Claude : room-net.js est donc le même partout.
(() => {
  if (!window.Peer || !window.RTCPeerConnection) return;
  const PREFIX = 'beeluff-1-', BEAT = 2000, LOST = 9000;
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);

  function open(id) {
    return new Promise((ok, no) => {
      const o = { debug: 0, ...(window.P2P_OPTS || {}) }, p = id ? new Peer(id, o) : new Peer(o); let done = false;
      const t = setTimeout(() => fail({ type: 'timeout' }), 10000);
      const fail = e => { if (done) return; done = true; clearTimeout(t); p.destroy(); no({ code: e.type }); };
      p.on('open', () => { if (!done) { done = true; clearTimeout(t); ok(p); } }); p.on('error', fail);
      // Service de mise en relation perdu : les liaisons déjà établies continuent, on se réinscrit pour les suivants.
      p.on('disconnected', () => { if (done && !p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch {} }, 1500); });
    });
  }

  // Une liaison : on n'envoie que ce qui change, chaque champ porte un numéro pour ignorer les paquets en retard.
  function link(conn, on) {
    let seen = Date.now(), dead = false; const last = {}, state = {}; let data = Object.freeze({});
    const close = () => { if (dead) return; dead = true; clearInterval(beat); try { conn.close(); } catch {} on.close(); };
    const send = m => { if (!dead && conn.open) try { conn.send(m); } catch {} };
    const beat = setInterval(() => { if (Date.now() - seen > LOST) close(); else send({ q: 0 }); }, BEAT);
    conn.on('data', m => {
      seen = Date.now(); if (dead || !isObj(m) || !isObj(m.p) || typeof m.q !== 'number') return;
      let n = 0; for (const k of Object.keys(m.p)) { if (k.length > 8 || k === '__proto__' || last[k] >= m.q) continue; last[k] = m.q; if (m.p[k] === null) delete state[k]; else state[k] = m.p[k]; n++; }
      if (n) { data = Object.freeze({ ...state }); on.data(); }
    });
    conn.on('close', close); conn.on('error', close); conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') close(); });
    return { close, send, get presence() { return data; }, busy: () => ((conn.dataChannel && conn.dataChannel.bufferedAmount) || 0) > 60000 };
  }

  async function join(name, asHost) {
    const target = PREFIX + name, peer = await open(asHost ? target : null), links = new Map(), subs = new Set();
    let me = {}, q = 0, patch = {}, queued = false, gone = false, left = [], fired = false, dialing = false;
    const peers = () => [{ peer: peer.id, sameTab: true, isMe: true, kind: 'viewer', presence: me }, ...[...links].map(([id, l]) => ({ peer: id, sameTab: false, isMe: false, kind: 'viewer', presence: l.presence }))];
    const fire = () => { if (fired) return; fired = true; queueMicrotask(() => { fired = false; const l = left; left = []; const p = peers(); subs.forEach(f => f({ peers: p, joined: [], left: l, updated: [] })); }); };
    const flush = () => {
      queued = false; const p = patch; patch = {}; q++; const { sn, ...light } = p;
      // Liaison encombrée : on saute cette image, la suivante la remplace.
      for (const l of links.values()) l.send({ q, p: sn && l.busy() ? light : p });
    };
    function add(conn) {
      const id = conn.peer;
      const ready = () => {
        const old = links.get(id), l = link(conn, { data: fire, close() { if (links.get(id) !== l) return; links.delete(id); left.push({ peer: id, presence: l.presence }); fire(); if (!asHost && !gone) redial(); } });
        links.set(id, l); if (old) old.close(); l.send({ q: ++q, p: me }); fire();
      };
      if (conn.open) ready(); else conn.on('open', ready);
    }
    const dial = () => new Promise((ok, no) => {
      const c = peer.connect(target, { serialization: 'json', reliable: false }); if (!c) return no({ code: 'network' });
      const stop = e => { clearTimeout(t); peer.off('error', stop); no({ code: (e && e.type) || 'timeout' }); }, t = setTimeout(() => { try { c.close(); } catch {} stop(); }, 12000);
      peer.on('error', stop); c.on('open', () => { clearTimeout(t); peer.off('error', stop); ok(); }); add(c);
    });
    async function redial() {
      if (dialing) return; dialing = true;
      for (let n = 0; n < 5 && !gone && !links.size; n++) { try { await dial(); } catch { await new Promise(r => setTimeout(r, 1200)); } }
      dialing = false;
    }
    if (asHost) peer.on('connection', c => { if (gone || links.size >= 12) c.close(); else add(c); });
    else for (let n = 0; ; n++) {
      // La partie vient peut-être d'être créée et n'est pas encore inscrite : on insiste un peu.
      try { await dial(); break; } catch (e) { if (n < 3 && e.code === 'peer-unavailable') { await new Promise(r => setTimeout(r, 1200)); continue; } gone = true; peer.destroy(); throw e; }
    }
    return {
      name, connected: () => !gone, peers,
      presence: async p => { for (const k in p) if (JSON.stringify(p[k]) !== JSON.stringify(me[k])) patch[k] = p[k]; const n = { ...me, ...p }; for (const k in n) if (n[k] === null) delete n[k]; me = n; if (Object.keys(patch).length && !queued) { queued = true; queueMicrotask(flush); } },
      onPeers: f => { subs.add(f); fire(); return () => subs.delete(f); },
      leave: async () => { gone = true; subs.clear(); for (const l of [...links.values()]) l.close(); setTimeout(() => peer.destroy(), 200); },
    };
  }
  window.P2P = { join, presence: async () => {}, onPeers: () => () => {} };
})();
