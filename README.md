# Plateforme Ticket - Socle Fullstack

Ce repository contient un socle de demarrage pour la plateforme Ticket:

- `frontend`: application Next.js (dashboard par role, tickets, contrats, maintenance)
- `backend`: API NestJS + Prisma + PostgreSQL

## Demarrage rapide

1. Copier le fichier d'environnement:

```bash
cp .env.example .env
```

2. Demarrer PostgreSQL et le SMTP de developpement (Mailpit) :

```bash
docker compose up -d postgres mailpit
```

   Interface des e-mails de test : `http://localhost:8025` (aucun mot de passe ; le `.env.example` pointe deja sur `127.0.0.1:1025`).
3. Installer les dependances:

```bash
npm install
```

4. Migrer la base:

```bash
npm run prisma:migrate --workspace backend
```

5. Injecter des donnees de demo (clients/equipements/tickets):

```bash
npm run prisma:seed --workspace backend
```

6. Lancer frontend + backend:

```bash
npm run dev
```

## Authentification (comptes demo)

Ouvrir la page `http://localhost:3000/login`.

- Super Admin: `admin@ticketflow.local` / `Passer123!`
- Ingenieur: `engineer@ticketflow.local` / `Passer123!`
- Commercial: `commercial@ticketflow.local` / `Passer123!`
- Client: `client@ticketflow.local` / `Passer123!`

Session frontend:

- le token est stocke dans un cookie `httpOnly` (`tf_access_token`)
- deconnexion propre via le bouton `Deconnexion` (suppression cookie)

## Administration Super Admin

- Interface admin: `http://localhost:3000/admin/users`
- Fonctions disponibles:
  - creer/supprimer un utilisateur
  - activer/desactiver un compte
  - assigner un ingenieur a un ticket
  - assigner un ingenieur a une maintenance

## Audit & notifications metier

- Les actions critiques sont journalisees dans:
  - `backend/runtime-logs/audit.log.jsonl`
  - `backend/runtime-logs/notifications.log.jsonl`

## Centre de notifications

- Page: `http://localhost:3000/notifications`
- Filtres disponibles: type, recherche texte

## E-mails (backend)

1. Copier `.env.example` vers **`.env`** a la racine (recommande) ou completer `backend/.env`. Le backend charge d abord ces `.env`, puis **`.env.example`** uniquement pour les cles encore vides (ex. SMTP Mailpit par defaut). Ne jamais committer de secrets dans `.env.example`.
2. Lancer `docker compose up -d mailpit` (ou avec `postgres` comme au demarrage rapide). Ouvrir `http://localhost:8025` pour lire les messages. Redemarrer le backend apres tout changement de `.env`.
3. Pour **Gmail** ou un autre fournisseur en production, remplacer dans `.env` les variables `SMTP_*` et `MAIL_FROM` (voir commentaires dans `.env.example`).
4. Chaque **nouveau client catalogue** doit avoir un **e-mail** : destinataire des notifications a la **creation d'un ticket** et maintenance terminee.
5. Optionnel : `MAIL_NOTIFY_TO` pour une copie interne (BCC si l'email client est different).

Comportement :

- Sans `SMTP_HOST` (ou service SMTP arrete) : pas d'envoi ; log Nest `[mail sans SMTP]` ou erreur de connexion.
- Avec SMTP operationnel : envoi vers l'email du client ; si absent sur d'anciennes fiches, repli vers `MAIL_NOTIFY_TO`.

Apres redemarrage, verifier dans les logs Nest : `SMTP (verify) : connexion... OK` puis, a la creation d un ticket, `Email ticket envoye vers ...`. En cas d echec, la ligne `Echec envoi email ticket` contient le message renvoye par le serveur (souvent mot de passe d application Gmail manquant ou `MAIL_FROM` incompatible avec `SMTP_USER`). Penser aussi aux **indesirables** chez le destinataire.

Depannage `[mail sans SMTP]` alors qu un `.env` existe :

- Verifier que `SMTP_HOST` est bien renseigne (sans espaces superflus) dans `.env` a la racine **ou** dans `backend/.env`. Redemarrer le backend apres modification.
- Au demarrage, un avertissement `SMTP_HOST absent ou vide` confirme que la variable n est pas chargee.

## Recette V1

- Guide manuel: `docs/RECETTE_V1.md`
- Rapport exportable: `docs/RECETTE_V1_RAPPORT.md`
- Checklist release: `docs/RELEASE_V1.md`
- Versioning: `CHANGELOG.md`
- Smoke test API:

```bash
npm run test:v1
```
