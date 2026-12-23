'use strict';
// Fabrique la version « page Claude » dans site/dist à partir des fichiers du jeu.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.join(__dirname, 'dist');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
fs.mkdirSync(out, { recursive: true });
const wrap = f => `(function (module) {\n${rd(f)}\nmods['./${path.basename(f, '.js')}'] = module.exports;\n})({ exports: {} });\n`;
fs.writeFileSync(path.join(out, 'engine.js'), `// Règles du jeu : maps.js et game.js, assemblés par site/build.js\nwindow.Engine = (() => {\nconst mods = {}, require = n => mods[n];\n${wrap('maps.js')}${wrap('game.js')}return { ...mods['./maps'], ...mods['./game'] };\n})();\n`);
for (const f of ['public/news.js', 'public/style.css', 'public/audio.js', 'public/render.js', 'public/client.js', 'site/room-net.js', 'site/config.js']) if (fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(out, path.basename(f)));
fs.writeFileSync(path.join(out, 'levels.js'), 'window.LEVELS = ' + JSON.stringify(require('../maps').LEVELS) + ';\n');
// ---------- Version GitHub Pages : un seul fichier, donc jamais de mélange entre deux versions ----------
{
  const pages = path.join(root, 'docs'), lib = f => fs.readFileSync(path.join(root, 'node_modules', f), 'utf8').replace(/\/\/# sourceMappingURL=.*/g, '');
  const js = (name, code) => `<script>/* ${name} */\n${code.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  const built = f => fs.readFileSync(path.join(out, f), 'utf8');
  let p = rd('public/index.html');
  const rep = (a, b) => { if (p.split(a).length !== 2) throw new Error('introuvable : ' + a); p = p.replace(a, () => b); };
  rep('<link rel="stylesheet" href="style.css">', `<meta name="description" content="Des loups déguisés en moutons : un jeu de bluff à plusieurs, chacun sur son téléphone.">
<meta property="og:title" content="Bêêluff"><meta property="og:description" content="Fonds-toi dans le troupeau, repère les autres loups et croque-les. Chacun sur son téléphone.">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Bêêluff">
<style>\n${rd('public/style.css')}\n</style>`);
  rep('<script src="levels.js"></script>', [js('config', "window.PAGES = true;\nwindow.SITE_URL = location.origin + location.pathname.replace(/index\\.html$/, '');"), js('levels.js', built('levels.js')),
    js('PeerJS 1.5.5, licence MIT, https://peerjs.com', lib('peerjs/dist/peerjs.min.js')), js('qrcode-generator 1.4.4, licence MIT, Kazuhiko Arase', lib('qrcode-generator/qrcode.js')),
    js('engine.js', built('engine.js')), js('p2p.js', rd('site/p2p.js')), js('room-net.js', rd('site/room-net.js'))].join('\n'));
  for (const f of ['news.js', 'audio.js', 'render.js', 'client.js']) rep(`<script src="${f}"></script>`, js(f, rd('public/' + f)));
  fs.mkdirSync(pages, { recursive: true }); fs.writeFileSync(path.join(pages, 'index.html'), p); fs.writeFileSync(path.join(pages, '.nojekyll'), '');
  console.log('docs/index.html', Math.round(p.length / 1024) + ' Ko');
}
let h = rd('public/index.html');
const sub = (a, b) => { if (h.split(a).length !== 2) throw new Error('introuvable : ' + a); h = h.replace(a, () => b); };
sub('<title>Bêêluff</title>', `<title>Bêêluff</title>
<meta name="claude:search" content="Bêêluff est un jeu de bluff multijoueur en français, à jouer chacun sur son téléphone, de 2 à 8 joueurs. Chaque joueur est un loup déguisé en mouton, caché dans un troupeau : il faut repérer et croquer les autres loups sans se trahir. 35 mondes dessinés dans sept univers : campagne, forêt, nuit, hiver, désert, mer et fête, avec musique originale. Jeu de déduction, party game, social deduction game.">`);
sub('    <label for="name">', '    <div id="open"></div>\n    <label for="name">');
sub('<p id="err" role="alert"></p>', '<p id="err" role="alert"></p>\n  <div id="share"><claude-share></claude-share></div>');
sub('<script src="audio.js"></script>', '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>\n<script src="config.js"></script>\n<script src="engine.js"></script>\n<script src="room-net.js"></script>\n<script src="audio.js"></script>');
fs.writeFileSync(path.join(out, 'index.html'), h);
console.log(fs.readdirSync(out).join(' '));
