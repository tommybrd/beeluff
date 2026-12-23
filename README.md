# Bêêluff

Des loups déguisés en moutons, chacun sur son téléphone (2 à 8 joueurs).

**Jouer en ligne : https://tommybrd.github.io/beeluff/**

Un joueur crée la partie, les autres scannent son QR code ou tapent le code à 4 lettres.
L'hôte garde la page ouverte : c'est son téléphone qui mène la partie.

## Jouer en Wi-Fi avec un ordinateur
1. `npm install` (la première fois), puis `npm start`
2. Les téléphones, sur le même Wi-Fi, scannent le QR code affiché dans le terminal.
3. Un joueur crée la partie, les autres scannent le QR code de son écran ou tapent le code à 4 lettres.

Tests : `npm test` (règles, puis écrans : de faux téléphones Chrome jouent une vraie partie au doigt sur 11 tailles d'écran et ouvrent les 35 mondes).

Le serveur lit ses fichiers au démarrage : après une modification, il faut le relancer.

## Version en ligne (GitHub Pages)
`npm run build` fabrique `docs/index.html`, un fichier unique que GitHub Pages publie.
Il n'y a pas de serveur de jeu : les téléphones sont reliés directement entre eux (WebRTC).
Le service public PeerJS les met en relation grâce au code (`site/p2p.js`).

## Fichiers
- `maps.js` : les 35 mondes, leurs règles et leurs couleurs
- `game.js` : règles, moutons, loups automatiques
- `server.js` : pages web et réseau
- `public/` : affichage, musique, bruitages et commandes (tout le son est fabriqué par `audio.js`)
- `test.js`, `test-ecran.js` : tests des règles et de l'affichage

## Bibliothèques
`ws`, `qrcode`, PeerJS et qrcode-generator (licences MIT, voir `LICENCES-TIERCES.txt`).
