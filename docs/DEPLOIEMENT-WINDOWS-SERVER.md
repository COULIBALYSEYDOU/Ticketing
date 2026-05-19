# Déploiement TicketFlow sur Windows Server (Hyper-V interne)

Guide pas-à-pas pour déployer TicketFlow sur une VM Hyper-V Windows Server 2022, accessible à toute l'équipe Upsilon via le réseau interne.

## Sommaire

1. Pré-requis de la VM
2. Installation de Docker sur Windows Server
3. Récupération du code TicketFlow
4. Configuration des variables d'environnement
5. Lancement de la stack
6. Première initialisation (création de l'admin)
7. Exposition réseau et accès équipe
8. Maintenance courante

---

## 1. Pré-requis de la VM Hyper-V

**Configuration matérielle minimale recommandée pour la V1 :**

| Ressource | Valeur |
|---|---|
| **OS** | Windows Server 2022 Standard (Datacenter OK aussi) |
| **vCPU** | 4 |
| **RAM** | 8 GB |
| **Disque** | 80 GB SSD (Windows + Docker + DB + logs) |
| **Réseau** | Adaptateur Hyper-V interne avec IP fixe attribuée |

**Pré-requis Windows :**

- Windows Server 2022 mis à jour (KB plus récent appliqué)
- Compte administrateur local
- Connexion Internet (pour télécharger Docker et les images)
- Hyperviseur **imbriqué activé** si la VM tourne sur Hyper-V (sinon WSL2 ne marchera pas). Sur l'hôte Hyper-V, exécuter en PowerShell admin :
  ```powershell
  Set-VMProcessor -VMName "NomDeLaVM" -ExposeVirtualizationExtensions $true
  ```
  La VM doit être éteinte pour appliquer ce paramètre.

---

## 2. Installation de Docker sur Windows Server 2022

Deux chemins possibles :

### Option A — Docker Desktop (le plus simple, mais licence à vérifier)

**Licence** : gratuit pour les entreprises de **moins de 250 employés ET moins de 10 M$ de chiffre d'affaires**. Au-dessus, abonnement payant requis.

1. Télécharger Docker Desktop pour Windows : https://www.docker.com/products/docker-desktop/
2. Lancer l'installeur (`Docker Desktop Installer.exe`)
3. **Cocher "Use WSL 2 instead of Hyper-V"** pendant l'installation
4. Redémarrer la VM à la fin
5. Au premier lancement, Docker Desktop installe WSL2 automatiquement
6. Vérifier l'installation en PowerShell :
   ```powershell
   docker --version
   docker compose version
   ```

### Option B — Docker Engine via WSL2 (gratuit, sans licence Docker Desktop)

1. **Activer WSL2** en PowerShell admin :
   ```powershell
   wsl --install -d Ubuntu-22.04
   ```
   La VM redémarre, puis configure un user Ubuntu (login + password).

2. **Installer Docker Engine dans Ubuntu WSL2** :
   ```bash
   # Dans le terminal WSL2 Ubuntu
   sudo apt update
   sudo apt install -y ca-certificates curl gnupg
   sudo install -m 0755 -d /etc/apt/keyrings
   curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
   echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu jammy stable" | sudo tee /etc/apt/sources.list.d/docker.list
   sudo apt update
   sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo usermod -aG docker $USER
   ```
   Fermer/rouvrir le terminal WSL2 après ces commandes.

3. **Démarrer Docker au boot WSL2** : créer `~/.bashrc.docker` avec :
   ```bash
   if ! pgrep -x dockerd > /dev/null; then
     sudo service docker start
   fi
   ```
   Et ajouter `source ~/.bashrc.docker` dans `~/.bashrc`.

---

## 3. Récupération du code TicketFlow

Deux possibilités selon ton workflow Git :

### Si le code est sur un dépôt Git (GitHub, GitLab, Bitbucket) :

```powershell
# Dans PowerShell (ou WSL2 Ubuntu)
cd C:\Deployments
git clone https://github.com/upsilon/ticketflow.git
cd ticketflow
```

### Si tu transfères le code manuellement :

1. Compresser le dossier `projet_devis2_ticket` en `.zip` sur ta machine de dev (en **excluant** `node_modules/`, `.next/`, `dist/`)
2. Le transférer sur la VM (RDP avec partage du presse-papier, ou partage réseau)
3. Décompresser dans `C:\Deployments\ticketflow`

---

## 4. Configuration des variables d'environnement

```powershell
cd C:\Deployments\ticketflow
copy .env.production.example .env
notepad .env
```

**Remplir au minimum ces variables** :

```
POSTGRES_PASSWORD=<un mot de passe fort 20+ caracteres>
JWT_SECRET=<chaine aleatoire 64+ caracteres>
```

Générer un `JWT_SECRET` en PowerShell :
```powershell
[Convert]::ToBase64String((1..64 | %{Get-Random -Maximum 256}))
```

Les autres variables (SMTP, Anthropic API key) sont optionnelles à ce stade — l'app marche sans (mails et chatbot en mode dégradé).

---

## 5. Lancement de la stack

Dans le dossier `C:\Deployments\ticketflow` :

```powershell
docker compose -f docker-compose.prod.yml up -d --build
```

- `-d` : en arrière-plan (détaché)
- `--build` : construit les images backend/frontend depuis les Dockerfile

**Premier lancement** : 5-10 minutes (téléchargement images Postgres/Node + build).

**Vérifier l'état** :
```powershell
docker compose -f docker-compose.prod.yml ps
```

Tu dois voir 3 services `running` (postgres, backend, frontend).

**Voir les logs en temps réel** :
```powershell
docker compose -f docker-compose.prod.yml logs -f
```

Pour quitter les logs : `Ctrl+C` (les services restent actifs).

---

## 6. Première initialisation — création de l'admin

Au premier déploiement, la base PostgreSQL est vide. Il faut lancer le seed Prisma pour créer un utilisateur administrateur initial.

```powershell
docker compose -f docker-compose.prod.yml exec backend npx prisma db seed
```

Cela crée les comptes de démonstration (admin, engineer, commercial, client) avec le mot de passe `Passer123!`.

**⚠️ En production réelle, changer immédiatement ces mots de passe** depuis l'interface admin.

---

## 7. Exposition réseau — accès depuis l'équipe

### A. Trouver l'IP de la VM

En PowerShell sur la VM :
```powershell
ipconfig | findstr IPv4
```

Récupérer l'IP du réseau interne, par exemple `192.168.1.142`.

### B. Ouvrir le port 3000 dans le pare-feu Windows

```powershell
New-NetFirewallRule -DisplayName "TicketFlow Frontend" -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow
```

### C. Accès depuis un poste de l'équipe

Tout poste sur le même réseau interne ouvre dans son navigateur :

```
http://192.168.1.142:3000
```

Et se connecte avec un compte (`admin@ticketflow.local` / `Passer123!` après le seed).

---

## 8. Maintenance courante

### Mettre à jour le code et redéployer

```powershell
cd C:\Deployments\ticketflow
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

### Arrêter la stack (sans supprimer les données)

```powershell
docker compose -f docker-compose.prod.yml stop
```

### Tout supprimer (incluant les données — DANGER en prod)

```powershell
docker compose -f docker-compose.prod.yml down -v
```

### Sauvegarde de la base de données

```powershell
docker exec ticketflow-postgres pg_dump -U ticket_user ticket_platform > backup-$(Get-Date -Format "yyyyMMdd-HHmm").sql
```

À planifier dans une tâche planifiée Windows (1 fois par nuit minimum).

### Restauration depuis sauvegarde

```powershell
Get-Content backup-20260518-2300.sql | docker exec -i ticketflow-postgres psql -U ticket_user -d ticket_platform
```

---

## Dépannage rapide

| Symptôme | Cause probable | Solution |
|---|---|---|
| `docker compose up` échoue avec "permission denied" | Docker n'est pas démarré ou user pas dans le groupe `docker` | Démarrer Docker Desktop, ou `sudo usermod -aG docker $USER` puis reconnexion |
| Le frontend tourne mais affiche "Connection refused" sur les requêtes API | Le backend n'est pas démarré ou pas joignable | `docker compose logs backend` pour voir l'erreur, vérifier que Postgres est healthy |
| Page blanche dans le navigateur de l'équipe | Pare-feu Windows bloque le port 3000 | Vérifier la règle créée à l'étape 7.B |
| Login échoue avec "Identifiants incorrects" | Seed pas encore lancé | Refaire l'étape 6 |
| Mails non envoyés | SMTP_HOST vide ou Brevo pas validé | Voir les logs backend `[MAIL ...]`, configurer un SMTP qui marche |
| Chatbot répond "Service indisponible" | Clé Anthropic invalide ou crédits épuisés | Vérifier `ANTHROPIC_API_KEY` dans `.env`, vérifier crédits sur console.anthropic.com |
