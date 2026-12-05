# Conversion de db.sql

Firestore ne crée pas de tables vides : une collection apparaît à la première écriture.
Le SQL fourni ne contient aucune donnée à importer. Les règles et les fonctions
TypeScript représentent son schéma ; `seed.mjs` crée uniquement des exemples facultatifs.

| SQL | Firestore |
| --- | --- |
| users.id | users/{Firebase Auth UID} |
| users.username, email | champs du document privé users/{uid} |
| password_hash | Firebase Authentication uniquement, jamais Firestore |
| posts.id, comments.id, reactions.id | identifiants de documents générés |
| user_id | UID Firebase Authentication |
| post_id | identifiant du document posts |
| created_at, updated_at | Timestamp serveur ; mise à jour explicite de updated_at |
| reaction_by_post | fonction reactionByPost() : publications + agrégations count |

Les quatre collections restent au premier niveau : users, posts, comments, reactions.
Les règles vérifient les propriétaires, les champs, les dates et l'existence des
références lors de la création. L’identifiant d’un cœur combine le post et l’UID pour limiter chaque membre à un cœur par publication. L'e-mail et son unicité sont gérés par Auth ;
le document users ne sert pas à authentifier. Les profils sont privés.

Le service `app/src/services/moodwall.ts` fournit les écritures et l'équivalent de
la vue SQL pour le fil. La vue calcule le compte à la
lecture (une requête d'agrégation par publication), sans compteur stocké.
Le retrait d’un post efface son titre et son contenu et le masque du fil. Les suppressions physiques de posts et de profils sont bloquées côté client pour éviter
les références orphelines ; une future suppression doit gérer les dépendances
côté backend. Firestore ne fournit pas de clés étrangères ou de cascades SQL.

Depuis la racine :

```bash
npm install
npx firebase login
npx firebase deploy --only firestore --project s5-appli
```

Créer auparavant la base Firestore `(default)` dans la console Firebase.
Pour les exemples facultatifs, utiliser un UID déjà créé dans Authentication :

```bash
# GOOGLE_APPLICATION_CREDENTIALS pointe vers un compte de service externe au dépôt.
npm run db:seed -- --uid UID_FIREBASE_EXISTANT
```

Ce script utilise les droits Admin et n'est jamais exécuté au démarrage de l'app.
Il ne remplace ni document existant ni mot de passe et ne crée pas de compte Auth.
Ne pas mettre de fichier de compte de service dans le frontend.
