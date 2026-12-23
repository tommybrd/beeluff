'use strict';
// Nouveautés affichées sur la page d'accueil, de la plus récente à la plus ancienne.
// Pour annoncer une mise à jour : ajouter un bloc en haut de la liste, avec un nouvel `id`.
// Les `slides` du premier bloc forment le tuto, montré une seule fois par téléphone et par `id`.
window.NEWS = [
  { id: '2026-12-23-pouvoirs', date: '23 décembre 2026', title: 'Pouvoirs et mini-points', slides: [
    ['⚡👃🛡️🦷👻', 'Ramasse des pouvoirs', 'Passe sur une bulle : ton pouvoir s’affiche avec le temps qui reste. Toi seul le vois.'],
    ['🐑👀', 'Le bluff continue', 'Les moutons ramassent aussi des bulles. Mais un mouton qui file à toute allure, c’est louche…'],
    ['🐑 10 = 1', 'Des mini-points', 'Chaque vrai mouton croqué donne un mini-point. Dix mini-points font un point.'],
    ['🐦‍⬛', 'Éliminé ? Effraie !', 'Tu deviens un corbeau. Survole le champ et touche « Effrayer » : les moutons détalent, les loups hésitent.'],
    ['🔗💬', 'Invite et discute', 'Dans la salle, copie le lien pour tes amis. La bulle blanche ouvre le chat.'],
  ], items: [
    ['Cinq pouvoirs', 'turbo, flair, bouclier, grand croc et cape. L’hôte peut les couper.'],
    ['Mini-points', 'un par vrai mouton croqué, dix pour gagner un point.'],
    ['Corbeau utile', 'une fois éliminé, ton cri fait fuir les moutons autour de toi.'],
    ['Icônes', 'le son, la sortie et le croc se reconnaissent d’un coup d’œil.'],
  ] },
  { title: 'La grande mise à jour', items: [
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
