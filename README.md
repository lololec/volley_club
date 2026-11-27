# Volley Club : GitHub + Supabase

- **GitHub** garde les fichiers du site et les publie tout seul avec **GitHub Pages** (gratuit pour un dépôt **public**).
- **Supabase** garde les données : adhérents, séances, inscriptions, équipes (gratuit).
- Les adhérents n'ont **pas de compte** à créer : ils ouvrent le lien et choisissent leur nom.

Le dépôt est public, donc tout le monde peut lire le code du site. Il ne contient **aucun secret** : ton code admin n'y figure pas, et la seule clé utilisée est la clé publique de Supabase.

Compte 30 minutes la première fois. Rien à installer sur ton ordinateur.

## Ce que contient le dossier

| Chemin | À quoi il sert |
|---|---|
| `site/` | Le site (`index.html`, `backend.js`, icônes). `config.js` est recréé automatiquement à chaque publication |
| `supabase/migrations/…_init.sql` | Crée la base de données et ses droits d'accès |
| `.github/workflows/deploy.yml` | Publie le site à chaque modification |
| `scripts/make-config.js` | Écrit `config.js` à partir de tes variables GitHub et refuse une clé secrète |
| `workflow-deploy.yml` | Copie visible de `deploy.yml` (voir l'étape B2 si le dossier `.github` ne part pas) |

## A. Supabase : la base de données

1. Va sur **supabase.com**, **Start your project**, crée un compte.
2. **New project** : nom `volley-club`, un mot de passe de base de données (garde-le de côté), une région en Europe, plan **Free**. Attends environ 2 minutes.
3. Ouvre **SQL Editor**, **New query**. Colle tout le contenu de `supabase/migrations/20261127000000_init.sql` et clique sur **Run**. Tu dois voir « Success ».
4. Dans une **nouvelle requête**, colle cette seule ligne avec **ton** code admin (8 caractères ou plus) et clique sur **Run** :

   ```sql
   select public.set_admin_code('mon-code-admin-12');
   ```
5. Ouvre **Project Settings**, **API Keys** (ou « API »). Copie :
   - l'**adresse du projet** (*Project URL*, elle finit par `.supabase.co`) ;
   - la **clé publique** : *publishable* (`sb_publishable_…`), ou à défaut *anon*.

   Ne copie jamais la clé « secret » ni « service_role ».

## B. GitHub : le site

1. Crée un compte sur **github.com**, puis **New repository** : nom `volley-club`, visibilité **Public**. Clique sur **Create repository**.
2. Envoie les fichiers : sur la page du dépôt vide, clique sur **uploading an existing file**. Dézippe le dossier, sélectionne **tout son contenu** et glisse-le dans la page, puis **Commit changes**.

   Le dossier `.github` est caché sur certains ordinateurs. Vérifie qu'il apparaît dans la liste du dépôt. Sinon : **Add file**, **Create new file**, tape le nom `.github/workflows/deploy.yml` (les `/` créent les dossiers), colle le contenu de `workflow-deploy.yml`, et valide.
3. Ajoute tes deux réglages : **Settings**, **Secrets and variables**, **Actions**, onglet **Variables**, **New repository variable** :
   - `SUPABASE_URL` : l'adresse du projet ;
   - `SUPABASE_KEY` : la clé publique.
4. Active la publication : **Settings**, **Pages**, **Build and deployment**, **Source : GitHub Actions**.
5. Ouvre l'onglet **Actions**, clique sur **Publier le site**, puis **Run workflow**. Le premier envoi de fichiers l'a déjà lancé, mais il échoue tant que les variables manquent : relance-le une fois l'étape 3 faite.

   Quand la pastille est verte, ton site est à `https://TON-PSEUDO.github.io/volley-club/` (l'adresse exacte est aussi dans **Settings**, **Pages**).

Si le workflow échoue, ouvre-le : le message rouge dit ce qui manque (variable absente, clé secrète collée par erreur, adresse mal écrite).

## C. Premier lancement

1. Ouvre l'adresse du site sur ton téléphone. La page **Qui es-tu ?** s'affiche, la liste est vide.
2. Touche le **cadenas** en haut à droite et saisis ton code admin.
3. Dans **Événements**, ajoute tes créneaux de chaque semaine et tes événements exceptionnels.
4. Dans **Adhérents**, colle ta liste de noms (un par ligne, séparés par des virgules, ou l'export d'un groupe WhatsApp), puis règle les étoiles de chacun.
5. Touche **Quitter la session admin** et envoie l'adresse du site à tes adhérents.

Pour l'ajouter à l'écran d'accueil : sur iPhone, bouton Partager de Safari puis « Sur l'écran d'accueil ». Sur Android, menu ⋮ de Chrome puis « Ajouter à l'écran d'accueil ».

## Mettre à jour le site

Modifie ou remplace un fichier dans le dépôt GitHub : le site se republie tout seul en une ou deux minutes. Les données restent dans Supabase.

## Avec la ligne de commande (facultatif)

Si tu as `git` et la commande `gh` (GitHub CLI), dans le dossier du projet :

```bash
git init -b main && git add . && git commit -m "Volley Club"
gh repo create volley-club --public --source=. --push
gh variable set SUPABASE_URL --body "https://xxxxxxxx.supabase.co"
gh variable set SUPABASE_KEY --body "sb_publishable_..."
```

Puis fais l'étape B4 (Settings, Pages, Source : GitHub Actions) et relance le workflow.

## À savoir

- **GitHub Pages est gratuit pour les dépôts publics.** Avec un dépôt privé, il faut un compte payant.
- **Supabase met en pause un projet gratuit** presque inactif pendant 7 jours. Quelques visites par jour suffisent à l'éviter. S'il est en pause, ouvre-le dans Supabase et clique sur **Resume project** : les données sont conservées jusqu'à un an ([Project Pausing](https://supabase.com/docs/guides/platform/free-project-pausing)).
- **Code admin oublié ou à changer :** relance la ligne `select public.set_admin_code('nouveau-code');` dans le SQL Editor. Rien n'est perdu.
- **Ce que le code protège :** sans lui, personne ne peut modifier les adhérents, les niveaux, les créneaux ni les événements. Un code long est plus sûr.
- **Ce qui est ouvert à tous :** toute personne qui a l'adresse du site peut voir les séances, s'inscrire à la place de quelqu'un et modifier les équipes. Il n'y a pas de vérification d'identité.
- **Les niveaux ne sont pas secrets :** le site ne les montre qu'à l'admin, mais quelqu'un qui sait interroger la base pourrait les lire.
- **Sauvegarde :** dans Supabase, **Table Editor**, table `docs`, tu peux exporter les données en CSV.
- **Nom mémorisé :** le nom choisi par chaque adhérent est mémorisé sur son téléphone.
