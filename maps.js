'use strict';
// Dimensions du champ (téléphone tenu à la verticale) et définition des mondes.
// Les commandes sont sous le champ : les pouces ne cachent jamais un mouton.
const W = 820, H = 1080;
const GATE = { x: 410, y: 104 };
const PACKS = { pre: 'La campagne', foret: 'La forêt', nuit: 'La nuit', hiver: 'L’hiver', sec: 'Le désert', mer: 'La mer', fete: 'La fête' };

const R = { tree: 46, hay: 58, pine: 42, cactus: 34, palm: 36, rock: 54, shroom: 42, barrel: 36 };
const put = (k, ...pts) => pts.map(([x, y, r]) => ({ x, y, r: r || R[k], k }));
const dots = pts => pts.map(([x, y]) => ({ x, y }));
const SIX = [[160, 270], [660, 270], [410, 430], [150, 720], [670, 720], [410, 950]];
// Couleurs : sol, ombre, lumière, clôture.
const C = {
  vert: ['#8fcf5b', '#7cbd49', '#a5dd72', '#fffaf0'], ocre: ['#e6bf6a', '#d6aa50', '#f1d08a', '#8a5a3a'], rose: ['#f0a08a', '#e38c76', '#f7b8a2', '#fff0e2'],
  brume: ['#4a5f86', '#3f5277', '#5a7099', '#8b98b8'], violet: ['#9a86cf', '#8a75c1', '#ab99dc', '#f3e9ff'],
};

/* Règles possibles d'un monde (elles se combinent) :
   patches trèfles · zones+shelter enclos ou abris · sight/lights vue limitée · nap sieste · beasts vrais loups · ice glisse · wind rafales
   mud zones lentes · portals terriers · dance ronde · lamps projecteurs · fall projectiles · swap échange de moutons · dog chien
   gold trèfle d'or · flow courant · shrink terrain qui rétrécit · tints troupeau coloré · speed allure · cd délai entre deux morsures */
const MAPS = {
  // ---------- La campagne ----------
  trefles: {
    pack: 'pre', icon: '🍀', name: 'Les Trèfles', look: C.vert, rule: 'Arrête-toi pour brouter les 6 carrés de trèfles sans te faire repérer, ou croque tous les autres loups.',
    obstacles: put('tree', [410, 660]), patches: dots(SIX),
  },
  enclos: {
    pack: 'pre', icon: '🎯', name: 'Les Trois Enclos', look: C.ocre, rule: 'Quand la bergère appelle un enclos, rejoins-le avant la fin du temps. Les loups en retard sont trahis.',
    obstacles: put('hay', [640, 930]),
    zones: [{ x: 215, y: 320, r: 130, c: 0, n: 'rouge' }, { x: 600, y: 580, r: 130, c: 1, n: 'bleu' }, { x: 215, y: 850, r: 130, c: 2, n: 'jaune' }],
  },
  sieste: {
    pack: 'pre', icon: '😴', name: 'La Sieste', look: C.rose, rule: 'Au coup de sifflet, lâche le joystick : tout loup qui bouge encore est trahi.',
    obstacles: [...put('tree', [260, 500, 44]), ...put('hay', [580, 800])], nap: true,
  },
  riviere: {
    pack: 'pre', icon: '🌊', name: 'La Rivière', look: ['#a3d468', '#8fc255', '#b8e27f', '#fffaf0'], deco: 'flower', rule: 'Le courant emporte ceux qui traversent. Six carrés de trèfles t’attendent des deux côtés de l’eau.',
    obstacles: put('rock', [250, 590, 34], [590, 640, 34]), flow: { y0: 520, y1: 710, v: 62 }, patches: dots([[150, 230], [650, 250], [410, 380], [170, 850], [660, 830], [410, 960]]),
  },
  moulin: {
    pack: 'pre', icon: '🌬️', name: 'Le Moulin', look: ['#c8d85a', '#b5c647', '#d8e674', '#fffaf0'], deco: 'flower', air: 'petal', rule: 'Les rafales poussent tout le troupeau. Laisse-toi porter : lutter contre le vent, c’est suspect.',
    obstacles: put('hay', [230, 420], [590, 640], [250, 880]), wind: { calm: [4, 7], len: 2.6, str: 120 },
  },
  orage: {
    pack: 'pre', icon: '⛈️', name: 'L’Orage', look: ['#6fae7a', '#5f9d6b', '#82bf8c', '#e8efe4'], rule: 'Quand l’orage gronde, cours sous un parasol. Les loups restés sous la pluie sont trahis.',
    obstacles: put('tree', [410, 610]), shelter: true, zones: [{ x: 190, y: 310, r: 125, c: 0 }, { x: 640, y: 400, r: 125, c: 2 }, { x: 200, y: 820, r: 125, c: 2 }, { x: 620, y: 890, r: 125, c: 0 }],
  },
  chien: {
    pack: 'pre', icon: '🐕', name: 'Le Chien', look: ['#b9d06a', '#a6be57', '#cadf82', '#8a5a3a'], rule: 'Le chien flaire les loups : s’il aboie, un loup est tout près de lui. Garde tes distances, sans courir.',
    obstacles: put('hay', [200, 330], [620, 520], [260, 820]), dog: true,
  },
  foin: {
    pack: 'pre', icon: '🌾', name: 'Le Foin', look: ['#e9cf72', '#dabd58', '#f3de90', '#8a5a3a'], rule: 'Des bottes de foin partout : parfait pour une embuscade, terrible pour surveiller ses arrières.',
    obstacles: put('hay', [150, 290], [410, 290], [670, 290], [280, 480], [540, 480], [150, 670], [410, 670], [670, 670], [280, 860], [540, 860]),
  },
  tournesols: {
    pack: 'pre', icon: '🌟', name: 'Le Trèfle d’or', look: ['#9bd06a', '#88be56', '#b0de82', '#ffd97a'], deco: 'flower', rule: 'Un trèfle d’or pousse de temps en temps. Broute-le le premier pour gagner 1 point, si tu l’oses.',
    obstacles: put('tree', [230, 640], [600, 420]), gold: true,
  },
  // ---------- La forêt ----------
  verger: {
    pack: 'foret', icon: '🍎', name: 'Les Pommes', look: ['#d9a05a', '#c98d47', '#e6b473', '#5b3a2a'], deco: 'leaf', air: 'leaf', rule: 'Les pommes tombent ! Évite les ombres au sol : une pomme sur la tête et tu restes assommé.',
    obstacles: put('tree', [200, 330], [620, 330], [410, 580], [200, 830], [620, 830]), fall: { every: 1.5, n: 2, k: 'apple' },
  },
  champignons: {
    pack: 'foret', icon: '🍄', name: 'Les Terriers', look: ['#5fa08a', '#4f8f79', '#73b39d', '#f0e2c8'], deco: 'flower', rule: 'Entre dans un terrier et ressors par celui de la même couleur. Les moutons les empruntent aussi.',
    obstacles: put('shroom', [410, 420], [250, 660], [590, 800]), portals: [[[140, 230], [680, 930]], [[680, 250], [140, 900]], [[410, 620], [410, 960]]],
  },
  foret: {
    pack: 'foret', icon: '🌲', name: 'La Forêt', look: ['#4f9a5a', '#418a4c', '#63ab6d', '#8a5a3a'], deco: 'leaf', rule: 'Les arbres cachent tout le monde. Broute les 6 carrés de trèfles entre les troncs, ou chasse.',
    obstacles: put('pine', [270, 270], [540, 300], [150, 480], [680, 480], [290, 610], [540, 640], [140, 880], [690, 880], [290, 850], [540, 860]),
    patches: dots([[120, 250], [690, 260], [410, 470], [410, 760], [160, 1000], [660, 1000]]),
  },
  marais: {
    pack: 'foret', icon: '🐸', name: 'Le Marais', look: ['#7f9a58', '#6e8947', '#92ad6b', '#5b4a3a'], air: 'bubble', rule: 'La boue ralentit tout le monde. Un loup embourbé est une proie facile.',
    obstacles: put('tree', [410, 330], [400, 830]), mud: [{ x: 200, y: 420, r: 130 }, { x: 610, y: 600, r: 150 }, { x: 220, y: 780, r: 130 }, { x: 630, y: 940, r: 100 }], gold: true,
  },
  // ---------- La nuit ----------
  brouillard: {
    pack: 'nuit', icon: '🌫️', name: 'Le Brouillard', look: C.brume, dark: 1, rule: 'Tu ne vois que ce qui t’entoure. Les éclairs montrent tout le champ pendant un instant.',
    obstacles: put('tree', [250, 420, 44], [580, 780, 44]), sight: 240,
  },
  meute: {
    pack: 'nuit', icon: '🐺', name: 'La Meute', look: C.violet, rule: 'De vrais loups attaquent ! Sors de la bande rouge avant la charge, ou abrite-toi derrière un arbre ou du foin.',
    obstacles: [...put('tree', [590, 400], [590, 800]), ...put('hay', [220, 560])], beasts: true,
  },
  lucioles: {
    pack: 'nuit', icon: '✨', name: 'Les Lucioles', look: ['#2f5a5e', '#274d52', '#3a6b6e', '#7fa39a'], dark: 1, air: 'fly', rule: 'On ne voit que sous les nuées de lucioles et juste autour de soi. Guette la lumière, reste dans l’ombre.',
    obstacles: put('pine', [410, 520], [150, 640], [680, 700]), sight: 150, night: 1, lights: [{ x: 200, y: 330, r: 135 }, { x: 610, y: 440, r: 135 }, { x: 260, y: 850, r: 135 }, { x: 640, y: 930, r: 115 }],
  },
  pleinelune: {
    pack: 'nuit', icon: '🌕', name: 'La Pleine Lune', look: ['#4b4a86', '#403f77', '#5a5998', '#a9a7d6'], dark: 1, rule: 'La meute rôde dans le noir. Tu entends hurler avant de voir : reste près des lanternes.',
    obstacles: put('rock', [410, 560, 60]), sight: 215, night: 1, beasts: true, lights: [{ x: 190, y: 270, r: 130 }, { x: 640, y: 330, r: 130 }, { x: 180, y: 860, r: 130 }, { x: 640, y: 880, r: 130 }],
  },
  crocs: {
    pack: 'nuit', icon: '🦷', name: 'Les Crocs', look: ['#8a4f7a', '#7a426b', '#9c618c', '#f0cfe2'], rule: 'Ici, on peut croquer presque sans attendre. Personne n’est en sécurité bien longtemps.',
    obstacles: put('rock', [220, 430], [600, 720]), cd: 0.95,
  },
  // ---------- L'hiver ----------
  etang: {
    pack: 'hiver', icon: '⛸️', name: 'La Patinoire', look: ['#a9d8ee', '#97cae3', '#c3e6f6', '#7a5a4a'], deco: 'ice', air: 'snow', rule: 'Ça glisse ! Personne ne s’arrête net. Anticipe avant de mordre.',
    obstacles: put('rock', [410, 560]), ice: true,
  },
  neige: {
    pack: 'hiver', icon: '⛄', name: 'Boules de neige', look: ['#dfeaf6', '#cddcec', '#eff6fc', '#8a5a3a'], deco: 'snow', air: 'snow', rule: 'Des boules de neige pleuvent sur le troupeau. Sors des ombres, ou tu finis les pattes en l’air.',
    obstacles: put('pine', [200, 400], [620, 560], [260, 840]), fall: { every: 1.3, n: 2, k: 'snow' },
  },
  blizzard: {
    pack: 'hiver', icon: '❄️', name: 'Le Blizzard', look: ['#b7c9de', '#a5b9d0', '#cbdaea', '#6a5a7c'], deco: 'snow', air: 'blizzard', rule: 'On n’y voit rien et le vent te déporte. Les éclaircies ne durent qu’un instant.',
    obstacles: put('pine', [260, 360], [580, 700]), sight: 260, wind: { calm: [4, 7], len: 2.4, str: 105 },
  },
  chalets: {
    pack: 'hiver', icon: '🛖', name: 'Les Abris', look: ['#cfdff0', '#bccfe3', '#e2edf8', '#b5523f'], deco: 'snow', air: 'snow', rule: 'Quand la tempête arrive, file sous un abri. La neige profonde te ralentit : pars à temps !',
    obstacles: put('pine', [410, 300], [420, 860]), shelter: true, mud: [{ x: 410, y: 590, r: 130, k: 'snow' }], zones: [{ x: 180, y: 480, r: 128, c: 0 }, { x: 650, y: 480, r: 128, c: 0 }, { x: 640, y: 900, r: 120, c: 1 }, { x: 180, y: 900, r: 120, c: 1 }],
  },
  // ---------- Le désert ----------
  mirage: {
    pack: 'sec', icon: '🪞', name: 'Le Mirage', look: ['#f2c98a', '#e4b673', '#f9d9a5', '#a0623a'], deco: 'sand', rule: 'À chaque mirage, tu changes de mouton ! Retrouve-toi vite, et profite de l’effet de surprise.',
    obstacles: put('cactus', [220, 420], [620, 640], [300, 860]), swap: true,
  },
  canyon: {
    pack: 'sec', icon: '🪨', name: 'Le Canyon', look: ['#dd8f62', '#cc7c50', '#eaa57b', '#5b3049'], deco: 'sand', rule: 'La meute chasse entre les rochers. Mets toujours une pierre entre elle et toi.',
    obstacles: put('rock', [170, 330, 66], [640, 360, 66], [410, 560, 60], [170, 780, 66], [650, 800, 66]), beasts: true,
  },
  oasis: {
    pack: 'sec', icon: '🏝️', name: 'L’Oasis', look: ['#efd58d', '#e0c274', '#f8e4aa', '#8a5a3a'], deco: 'sand', rule: 'Le sable avance et le terrain rétrécit autour de l’oasis. Bientôt, tout le monde sera collé à toi.',
    obstacles: put('palm', [330, 540], [500, 660]), shrink: { to: [190, 340, 630, 860], c: '#c98d47' },
  },
  sables: {
    pack: 'sec', icon: '🌀', name: 'Sables mouvants', look: ['#e3b27a', '#d39f65', '#efc593', '#7a4a3a'], deco: 'sand', rule: 'Les tourbillons t’engluent. Six touffes de trèfle poussent juste à côté, bien sûr.',
    obstacles: put('cactus', [410, 310], [410, 800]), mud: [{ x: 220, y: 380, r: 120 }, { x: 600, y: 420, r: 120 }, { x: 410, y: 590, r: 115 }, { x: 210, y: 820, r: 120 }, { x: 620, y: 820, r: 120 }], patches: dots([[110, 230], [710, 250], [240, 590], [590, 600], [140, 980], [690, 980]]),
  },
  galop: {
    pack: 'sec', icon: '🏇', name: 'Le Galop', look: ['#f0b45c', '#e09f45', '#f8c87c', '#5b3a2a'], deco: 'sand', air: 'sand', rule: 'Tout le troupeau galope ! Suivre un suspect des yeux devient un vrai sport.',
    obstacles: put('cactus', [200, 560], [620, 400], [560, 850]), speed: 1.6,
  },
  // ---------- La mer ----------
  maree: {
    pack: 'mer', icon: '🏖️', name: 'La Marée', look: ['#f4dda0', '#e7cc86', '#fbeabb', '#fffaf0'], deco: 'sand', rule: 'La mer grignote la plage. Remonte vers la bergerie avec le troupeau, l’air de rien.',
    obstacles: put('palm', [180, 330], [640, 420]), shrink: { to: [40, 104, 780, 480], c: '#3f9fd0' },
  },
  phare: {
    pack: 'mer', icon: '💡', name: 'Le Phare', look: ['#4f8fa8', '#437f98', '#63a2ba', '#fffaf0'], rule: 'Le faisceau balaie la côte. Dans la lumière, ne bouge plus : un loup qui marche y est trahi.',
    obstacles: put('rock', [220, 500], [610, 760]), lamps: 1,
  },
  bateau: {
    pack: 'mer', icon: '⛵', name: 'Le Bateau', look: ['#c98f5a', '#b87f4c', '#d8a270', '#fffaf0'], deco: 'wood', rule: 'Ça tangue ! Le pont penche d’un bord à l’autre et tout le monde glisse avec.',
    obstacles: put('barrel', [250, 400], [570, 520], [270, 760], [590, 880]), wind: { calm: [0.8, 1.6], len: 2.6, str: 85, tilt: 1 },
  },
  cocotiers: {
    pack: 'mer', icon: '🥥', name: 'Noix de coco', look: ['#f3dc94', '#e5ca79', '#fbe9b2', '#8a5a3a'], deco: 'sand', rule: 'Un trèfle d’or pousse sous les cocotiers. Les noix de coco tombent, elles aussi.',
    obstacles: put('palm', [230, 350], [600, 330], [410, 600], [220, 860], [610, 860]), fall: { every: 1.8, n: 2, k: 'coco' }, gold: true,
  },
  // ---------- La fête ----------
  ronde: {
    pack: 'fete', icon: '💃', name: 'La Ronde', look: ['#f7a8b8', '#ee94a6', '#fcbecb', '#fffaf0'], air: 'confetti', rule: 'Quand l’accordéon part, tout le monde tourne dans le sens des aiguilles d’une montre. Suis la ronde !',
    obstacles: put('hay', [410, 590]), dance: true,
  },
  piste: {
    pack: 'fete', icon: '🪩', name: 'Le Disco', look: ['#6b4fa8', '#5d4297', '#7d61ba', '#ffd97a'], deco: 'floor', air: 'confetti', rule: 'On tourne quand la ronde part, on se fige au coup de sifflet. Écoute bien !',
    obstacles: put('barrel', [410, 590]), dance: true, nap: true,
  },
  carnaval: {
    pack: 'fete', icon: '🎭', name: 'Le Carnaval', look: ['#7fd0c4', '#6bbfb2', '#96dfd4', '#fffaf0'], air: 'confetti', rule: 'Les moutons ont trois couleurs, donc plus faciles à suivre. Mais les loups changent de costume en route !',
    obstacles: put('barrel', [240, 440], [580, 740]), tints: 1, swap: true,
  },
  cirque: {
    pack: 'fete', icon: '🎪', name: 'Le Cirque', look: ['#e2725b', '#d2614b', '#ee8a74', '#ffd97a'], deco: 'floor', rule: 'Deux projecteurs parcourent la piste. Quand ils t’éclairent, fige-toi comme les autres.',
    obstacles: put('barrel', [410, 460], [410, 760]), lamps: 2,
  },
};
const publicMap = k => ({ map: k, W, H, gate: GATE, patches: [], zones: [], sight: 0, ...MAPS[k] });
// Réactions toutes prêtes du chat (les smileys, puis les phrases).
const SMILEYS = ['😂', '😱', '😡', '😎', '🤫', '👀', '🐑', '🐺', '🦴', '👏'];
const PHRASES = ['Et voilà, croqué !', 'Je t’ai vu !', 'C’est pas moi !', 'Bêêê…', 'Bien joué !', 'Oups…', 'Miam !', 'Tous à l’enclos !', 'Encore une !', 'On y va ?'];
// Pouvoirs à ramasser : clé, icône, nom, durée en secondes, explication.
const POWERS = [
  { k: 'turbo', i: '⚡', n: 'Turbo', s: 7, d: 'tu cours bien plus vite' },
  { k: 'flair', i: '👃', n: 'Flair', s: 7, d: 'une flèche montre le loup le plus proche' },
  { k: 'bouclier', i: '🛡️', n: 'Bouclier', s: 12, d: 'le prochain croc rebondit sur toi' },
  { k: 'croc', i: '🦷', n: 'Grand croc', s: 8, d: 'tu croques plus loin et plus souvent' },
  { k: 'cape', i: '👻', n: 'Cape', s: 6, d: 'les autres ne te voient plus, sauf si tu croques' },
];
const MINI = 10; // moutons croqués pour gagner 1 point
const LEVELS = { powers: POWERS, mini: MINI, smileys: SMILEYS, phrases: PHRASES, packs: PACKS, list: Object.entries(MAPS).map(([k, m]) => ({ k, n: m.name, i: m.icon, p: m.pack })) };
module.exports = { W, H, GATE, MAPS, SMILEYS, PHRASES, POWERS, MINI, LEVELS, publicMap };
