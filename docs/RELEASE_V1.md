# Release checklist V1

## Version

- Version cible: `1.0.0`
- Date: `2026-05-01`
- Statut: validation manuelle UI effectuee (pret pour artefacts release / livraison)

## Build & tests

- [x] `npm run test:v1`
- [x] `npm run build` (backend `nest build` OK ; frontend : `npx tsc --noEmit` OK — lancer `npm run build --workspace frontend` / `next build` sur la machine de livraison pour valider la prod)
- [x] Verification manuelle parcours frontend (tickets/contrats/maintenance/dashboard/admin)
  - Backend + frontend en dev (`npm run dev:backend` / `npm run dev:frontend`), navigateur `http://localhost:3000`
  - **Connexion / deconnexion** : login compte interne + compte CLIENT ; deconnexion puis page protegee → redirection login
  - **Tickets** : liste, fiche detail, creation (interne) ; en CLIENT : liste filtree, creation si autorise, pas d’export CSV global interdit
  - **Contrats / maintenance** : listes, fiches, formulaires ; CLIENT : donnees limitees au bon client
  - **Dashboard / rapports** : chargement sans erreur ; CLIENT sans KPI/export internes reserves aux roles internes
  - **Admin** (SUPER_ADMIN) : page utilisateurs ; autres roles → pas d’acces admin
  - Cocher cette case une fois le parcours valide

## Securite minimale

- [x] Stockage du token en cookie `httpOnly` (`tf_access_token`)
- [x] Cookie `SameSite=Lax`
- [x] `secure` active en production
- [x] Endpoint de deconnexion propre (suppression cookie session)
- [x] Rotation/refresh token (login + endpoint `/auth/refresh` + rotation + revoke au logout + cookies `tf_refresh_token`)

## Observabilite

- [x] Journal audit (`backend/runtime-logs/audit.log.jsonl`)
- [x] Journal notifications (`backend/runtime-logs/notifications.log.jsonl`)
- [ ] Archivage des logs release

## Artifacts de recette

- [x] Plan de recette: `docs/RECETTE_V1.md`
- [x] Rapport de recette: `docs/RECETTE_V1_RAPPORT.md`
- [ ] Captures ecran des scenarios valides

## Go/No-Go

- GO si: smoke test vert, build vert, aucun bug critique ouvert.
- NO-GO si: regression auth/roles, erreur 500 bloquante, ou echec test smoke.

## Suite apres V1 (optionnel)

- **Deploiement** : variables `DATABASE_URL`, `JWT_SECRET`, `API_BASE_URL` / `NEXT_PUBLIC_API_BASE_URL`, `NODE_ENV=production` (cookie `secure`).
- **Refresh token** : livre avec rotation et invalidation au logout ; le prochain lot peut cibler l’optimisation UX et l’observabilite des renouvellements.
