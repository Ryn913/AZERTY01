# Ramadan en famille

Application web installable pour vivre le Ramadan en famille : horaires, contenu du jour, groupe familial, planning de l'iftar et cartes à partager.

- Produit et périmètre : `docs/PRD.md`
- Choix techniques, données et sécurité : `docs/ARCHITECTURE.md`
- Tâches de code : tableau Trello « Ramadan en famille — Développement »
- Juridique, contenu religieux, design, tests avec les familles et vente : tableau Trello « Ramadan en famille — Feuille de route »

## Au début de chaque session

1. Relire ce fichier.
2. Relire le tableau Trello « Développement ».
3. Vérifier qu'une seule carte est en cours, puis la reprendre.

## Façon de travailler

- Parler français, avec des mots simples et des phrases courtes.
- Avancer phase par phase et attendre la validation à la fin de chaque phase.
- Une seule carte en cours à la fois.
- Ne rien ajouter qui n'est pas dans une carte. Les nouvelles idées vont dans « Backlog ».
- En cas de doute, demander au lieu d'inventer.
- Après 2 échecs sur le même bug, s'arrêter et expliquer la cause probable.

### Pour chaque carte

1. Passer la première carte de « À faire » en « En cours ».
2. Annoncer le plan en quelques lignes.
3. Coder avec les tests, puis les lancer.
4. Ouvrir la PR, mettre son lien sur la carte, passer la carte en « En revue ».
5. Expliquer ce qui a été fait et comment le tester.
6. Après le OK, fusionner et passer la carte en « Terminé ».

Ne jamais fusionner sans ce OK. Dire clairement si un test échoue ou n'a pas été lancé.

## Git

- Pas de push direct sur `main`.
- Une branche et une PR par carte : `feat/...`, `fix/...`, `chore/...`.
- Commits conventionnels, description en français. Exemple : `feat: ajoute l'invitation familiale`.

## Stack

React, TypeScript strict, Vite, Tailwind CSS, React Router, TanStack Query, Zod, Supabase, Stripe, Cloudflare. Tests : Vitest, Testing Library, Playwright, pgTAP.

Ne pas ajouter de dépendance sans expliquer pourquoi elle est nécessaire.

## Commandes

Mettre cette liste à jour si elles changent. Node.js 26 est requis.

| Commande | Rôle |
|---|---|
| `npm ci` | Installer les dépendances |
| `npm run dev` | Lancer l'application en local |
| `npm run lint` | Vérifier le style du code |
| `npm run typecheck` | Vérifier les types |
| `npm test` | Lancer les tests unitaires |
| `npm run build` | Construire l'application |
| `npx playwright install chromium` | Installer le navigateur des tests de parcours, une fois par PC et après une mise à jour de Playwright |
| `npm run test:e2e` | Tester les parcours complets, en taille téléphone |
| `npm run db:start` | Lancer Supabase en local (Docker doit être ouvert) |
| `npm run db:reset` | Recréer la base locale depuis les migrations. Refuse toute base en ligne |
| `npm run test:db` | Tester la base et les droits, après `db:start` |
| `npx supabase stop` | Arrêter Supabase en local |
| `npm run contents:prepare` | Vérifier les fiches relues de `contenus/fiches.csv` et préparer leur import |
| `node scripts/create-push-keys.ts \| clip` | Créer les clés d'envoi des notifications et les copier sans les afficher. Une fois par base |
| `node scripts/build-cities.ts <cities5000.txt>` | Refaire la liste des villes depuis le fichier GeoNames |

La CI (`.github/workflows/ci.yml`) lance lint, types, tests, build, parcours et droits de la base, puis cherche les secrets et les dépendances vulnérables.

TypeScript reste en 6.0 tant que `typescript-eslint` n'accepte pas la version 7.

## Structure prévue

```text
docs/                  PRD et architecture
public/                icônes et fichiers statiques
scripts/               outils lancés à la main
src/
  app/                 routes, mise en page, configuration
  features/            une fonctionnalité par dossier
    prayer-times/
    daily-content/
    family/
    goals/
    iftar/
    share-cards/
    install/
    notifications/
    billing/
    account/
  components/          composants partagés
  lib/                 clients et outils partagés
supabase/
  migrations/          changements de la base
  functions/           Edge Functions
  tests/               tests pgTAP
tests/e2e/             tests Playwright
worker/                réponse de Cloudflare quand un fichier manque
```

Une fonctionnalité n'importe pas les fichiers internes d'une autre. Les tests unitaires sont à côté du code testé.

## Conventions de code

- Code, tables et fichiers en anglais. Interface, documentation et commits en français.
- Pas de `any`. Valider avec Zod toute donnée venant de l'extérieur.
- Mettre les calculs (horaires, plan de lecture, état Premium) dans des fonctions pures et testées.
- Dates stockées en UTC, affichées dans le fuseau de l'utilisateur.
- Interface pensée d'abord pour le téléphone, utilisable au clavier et au lecteur d'écran.
- Texte arabe avec `lang="ar"` et `dir="rtl"`.
- Prévoir les états chargement, vide, erreur et hors ligne.

## Sécurité

Le dépôt est **public**.

- Aucun secret, donnée réelle ou sauvegarde dans le code, les tests, les PR ou les journaux.
- Une variable `VITE_*` est visible par tous : jamais de secret dedans.
- Toute nouvelle table a RLS activé et des tests pour un membre, un non-membre et un visiteur.
- Les limites du gratuit et du Premium sont vérifiées côté serveur.
- Seul un webhook Stripe signé peut activer un abonnement.
- Ne jamais envoyer la ville ou la position de l'utilisateur au serveur.
- Ne jamais modifier une migration déjà appliquée : en créer une nouvelle.

## Règles religieuses et éthiques

- Ne jamais inventer ni reformuler un verset, un hadith, une source ou un degré d'authenticité.
- Ne publier aucun contenu sans validation par une personne formée et sans droits vérifiés.
- Dans les tests, utiliser des textes fictifs, clairement signalés comme exemples.
- Aucun classement, message culpabilisant ou argument religieux pour vendre.

## Une carte est finie quand

- Les critères d'acceptation sont remplis.
- Lint, types, tests et build passent.
- Les droits et les cas d'erreur sont testés si la carte touche aux données.
- La documentation est à jour si un choix a changé.
