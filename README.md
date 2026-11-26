# PushUp 2.0 — Web first

Nouvelle base web de PushUp 1v1. Le projet repart de zéro côté application : aucune APK Android n'est nécessaire pour utiliser cette première version.

## Stack
- Cloudflare Workers + Static Assets
- Frontend HTML/CSS/JavaScript responsive
- API Worker dans `src/worker.js`
- Cloudflare D1 prévu pour les comptes, duels, résultats et classements

## Développement
Installer Node.js et Wrangler, puis lancer :

```bash
npm install --save-dev wrangler
npx wrangler dev
```

Déploiement :

```bash
npx wrangler deploy
```

## Démo web

URL de prévisualisation : https://pushup1v1.arteuro07.workers.dev

Contrôle technique : https://pushup1v1.arteuro07.workers.dev/api/health

## État actuel
- [x] Nouvelle interface web responsive
- [x] Worker et endpoint de santé `/api/health`
- [ ] Base D1 et schéma SQL
- [ ] Authentification et profils
- [ ] Création / invitation de duel
- [ ] Synchronisation des scores en direct
- [ ] Détection des pompes par caméra
- [ ] Classements et historique

Les boutons de duel sont pour l'instant des aperçus d'interface. Aucun match ni score n'est encore enregistré.
