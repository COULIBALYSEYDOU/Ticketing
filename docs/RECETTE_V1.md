# Recette fonctionnelle V1

## Objectif

Valider les scenarios critiques du cahier des charges pour les 4 roles:

- Client
- Commercial
- Ingenieur
- Super Admin

## Pre-requis

1. Backend lance sur `http://localhost:3001`
2. Frontend lance sur `http://localhost:3000`
3. Donnees de demo injectees:

```bash
npm run prisma:seed --workspace backend
```

## Comptes de test

- `admin@ticketflow.local` / `Passer123!`
- `engineer@ticketflow.local` / `Passer123!`
- `commercial@ticketflow.local` / `Passer123!`
- `client@ticketflow.local` / `Passer123!`

## Scenarios manuels par role

### Client

- Connexion reussie, acces dashboard
- Consultation tickets, filtres statut/priorite
- Consultation contrats et notifications
- Consultation planning maintenance

### Commercial

- Connexion reussie
- Creation contrat
- Renouvellement contrat
- Verification dashboard commercial

### Ingenieur

- Connexion reussie
- Changement statut ticket
- Escalade ticket avec motif
- Changement statut maintenance + ajout lien PDF
- Verification notifications d'evenements

### Super Admin

- Connexion reussie
- Creation/suppression utilisateur
- Activation/desactivation utilisateur
- Assignation ticket -> ingenieur
- Assignation maintenance -> ingenieur
- Verification dashboard global multi-role

## Verification technique automatisee

Un smoke test API est disponible:

```bash
npm run test:v1
```

Ce test valide notamment:

- login/auth me
- controle d'acces des routes admin
- reporting tickets/maintenance/roles
- workflow ticket (creation -> assignation -> escalation)
- lecture audit + notifications

## Critere de validation V1

La V1 est consideree validee si:

- tous les scenarios manuels critiques passent
- `npm run test:v1` retourne un succes
- aucun blocage UX/API majeur n'est observe
