# PushUp Web 2.0

Version Web-first de PushUp, développée dans la branche `web-v2` du dépôt Android existant.

## Objectif du premier prototype

- Interface web mobile-first.
- Recherche d'un adversaire humain en temps réel via WebSocket.
- Bascule automatique vers un adversaire IA après 12 secondes sans joueur.
- Affichage explicite du type d'adversaire : `JOUEUR HUMAIN` ou `ADVERSAIRE IA · SIMULATION`.
- Synchronisation du score humain via un Durable Object Cloudflare.
- Déploiement du site et de l'API sur Cloudflare Workers.

## Stack

- React + TypeScript + Vite
- Cloudflare Workers (API et fichiers statiques)
- Cloudflare Durable Objects avec stockage SQLite (matchmaking WebSocket)
- GitHub Actions (build et déploiement)

## Développement local

Depuis ce dossier :

```sh
npm install
npm run dev
```

Pour construire :

```sh
npm run build
```

## Déploiement Cloudflare

Dans les paramètres du dépôt GitHub, ajouter les secrets :

- `CLOUDFLARE_API_TOKEN` : jeton API Cloudflare autorisant le déploiement Workers.
- `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte Cloudflare.

Le workflow `.github/workflows/pushup-web.yml` valide le build sur GitHub Actions et déploie automatiquement si les deux secrets existent. Le site sera publié sur l'adresse `workers.dev` attribuée par Cloudflare, sauf configuration de domaine personnalisé.

## État honnête du prototype

Cette première base valide l'interface, la connexion WebSocket, l'association de deux connexions humaines et la synchronisation d'un score de test. Le bouton « Ajouter une pompe » est provisoire : le comptage caméra n'est pas encore implémenté.

Le score de l'adversaire IA est pour l'instant une simulation côté navigateur et est marqué comme tel. Avant toute compétition classée, il faudra déplacer la simulation et la validation des scores côté serveur, ajouter les comptes, la persistance D1, les protections anti-triche et les tests de reconnexion.

La caméra restera locale au téléphone. Aucune vidéo ne doit être transmise à Cloudflare.
