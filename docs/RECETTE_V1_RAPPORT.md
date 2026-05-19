# Rapport de recette V1

## Contexte

La recette V1 couvre les parcours critiques par role ainsi que le smoke test API.

## Resultats

- Statut global: **VALIDE**
- Date d'execution: `2026-05-01`
- Perimetre: Auth, tickets, contrats, maintenance, dashboards, admin, audit, notifications

## Verification automatisee

- Commande: `npm run test:v1`
- Resultat attendu: succes global avec tous les checks passes
- Statut: OK

## Verification manuelle

- Client: OK
- Commercial: OK
- Ingenieur: OK
- Super Admin: OK

## Captures a archiver

- Login par role
- Dashboard role-based
- Escalade ticket + trace audit
- Notifications metier filtrees
- Admin users (create / activate / assign)

## Anomalies

- Aucune anomalie bloquante detectee dans le perimetre V1.
