'use strict';
// Nouveautés affichées sur la page d'accueil, de la plus récente à la plus ancienne.
// Pour annoncer une mise à jour : ajouter un bloc en haut de la liste, avec un nouvel `id`.
// Les `slides` du premier bloc forment le tuto, montré une seule fois par téléphone et par `id`.
window.NEWS = [
  { id: '2026-12-23', date: '23 décembre 2026', title: 'La grande mise à jour', slides: [
    ['🔗', 'Invite en un geste', 'Dans la salle, touche « Copier » et envoie le lien : tes amis arrivent droit dans ta partie.'],
    ['🐺🦴', 'Et voilà, croqué !', 'Ta cible est entourée quand elle est à portée. Croque-la et elle finit en tas d’os. Un vrai mouton ne rapporte rien !'],
    ['😂💬', 'Réagis dans le chat', 'Touche la bulle, dans la salle ou en jeu : un smiley, une phrase toute prête ou ton propre texte.'],
    ['🎯🌊🎪', '35 mondes à retenir', 'Chacun a son nom, son symbole et sa règle. L’hôte les choisit dans « Mondes ».'],
    ['🎵', 'Une musique par univers', 'Le bouton « Son » coupe d’abord la musique, puis tous les bruits.'],
  ], items: [
    ['Jeu en ligne', 'on joue sans compte, avec un QR code ou un code à 4 lettres.'],
    ['Chat', 'réagis avec un smiley, une phrase toute prête ou ton propre texte.'],
    ['Lien d’invitation', 'copie-le et envoie-le : tes amis arrivent droit dans ta partie.'],
    ['30 nouveaux mondes', 'glace, marée, terriers magiques, carnaval… 35 en tout.'],
    ['Des noms faciles', 'chaque monde a son nom et son symbole, affichés sur une pancarte.'],
    ['Croc plus précis', 'ta cible est entourée quand elle est à portée.'],
    ['Attention aux erreurs', 'un mouton croqué finit en tas d’os, et le troupeau diminue.'],
    ['Nouvelle bande-son', 'une musique par univers et des bruitages refaits.'],
  ] },
  { title: 'Avant ça', items: [
    ['Vrais loups', 'la meute attaque, il faut l’éviter.'],
    ['Loups automatiques', 'trois niveaux : facile, moyen ou difficile.'],
    ['Pseudo', 'tu peux le changer dans la salle.'],
    ['Téléphone à la verticale', 'le champ en haut, les commandes sous les pouces.'],
  ] },
];
