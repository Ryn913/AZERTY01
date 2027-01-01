# Architecture : Ramadan en famille

- **Statut :** validé le 30 décembre 2026
- **Date :** 30 décembre 2026
- **Référence :** [PRD.md](PRD.md)

## 1. Principes

1. **Simple :** deux personnes et 37 jours. Le moins de services et de code possible.
2. **Gratuit au départ :** aucun abonnement technique obligatoire pour 20 familles.
3. **Privé par défaut :** on ne stocke que ce qui est nécessaire.
4. **La base de données fait respecter les droits**, pas seulement l'interface.
5. **Prêt pour les stores :** le même code doit pouvoir être emballé pour iPhone et Android.

## 2. Vue d'ensemble

```text
Téléphone ou ordinateur
  Application web installable (React)
  - calcule les horaires sur l'appareil
  - crée les cartes à partager sur l'appareil
        |
        | HTTPS
        v
Cloudflare : fichiers de l'application
Supabase (région UE)
  - Auth : connexion
  - PostgreSQL + RLS : données et droits
  - Edge Functions : paiement, webhooks, notifications
        |
        +--> Stripe : paiement et factures
        +--> Services push d'Apple, Google et Mozilla
```

## 3. Stack et justification

| Besoin | Choix | Pourquoi | Écarté |
|---|---|---|---|
| Interface | React, TypeScript strict, Vite | Très répandu, simple à tester, donne des fichiers statiques faciles à emballer pour les stores | Next.js : rendu serveur inutile ici |
| Style | Tailwind CSS | Rapide et cohérent | Grosse bibliothèque de composants |
| Navigation | React Router | Très répandu, gère les adresses, le bouton retour et les liens d'invitation | Wouter : plus léger, mais plus de choses à écrire nous-mêmes |
| Application installable | PWA avec `vite-plugin-pwa` | Écran d'accueil, hors ligne, notifications | Application native dès la V1 : trop long |
| Données côté client | TanStack Query | Cache et états de chargement fiables | Gestion d'état globale : pas nécessaire |
| Validation | Zod | Mêmes règles pour les formulaires et les fonctions serveur | Validation écrite à la main |
| Données, connexion, serveur | Supabase, région UE | PostgreSQL, authentification et fonctions réunis | Serveur maison : plus de maintenance |
| Hébergement | Cloudflare, fichiers statiques | Requêtes statiques gratuites et illimitées | Vercel Hobby : interdit pour un usage commercial |
| Liste des villes | GeoNames, réduite à environ 17 000 villes (licence CC BY 4.0) | Position et fuseau horaire de chaque ville, usage commercial permis | Service de recherche en ligne : il recevrait la ville de l'utilisateur |
| Horaires | `adhan` (licence MIT) | Calcul sur l'appareil, hors ligne, sans envoyer la position | API externe : dépendance et fuite de position |
| Paiement | Stripe Checkout et portail client | Aucune carte bancaire chez nous, résiliation incluse | Formulaire de paiement maison |
| Tests | Vitest, Testing Library, Playwright, pgTAP | Logique, écrans, parcours complets, droits en base | |
| Stores, plus tard | Capacitor | Réutilise l'application web | Réécriture native |

### Limites des offres gratuites

| Service | Limite connue | Conséquence |
|---|---|---|
| Supabase | 500 Mo de base, 50 000 utilisateurs actifs par mois, 2 projets actifs | Large pour 20 familles. Un projet de test, un projet public |
| Supabase | Projet mis en pause après 7 jours de faible activité | Vérification quotidienne, surtout avant le lancement |
| Supabase | Service d'e-mails intégré : 2 messages par heure, non prévu pour la production | Ne peut pas servir à la connexion par e-mail |
| Cloudflare | 100 000 requêtes dynamiques par jour, fichiers statiques illimités | Aucun problème : nous n'utilisons que des fichiers statiques |

**À vérifier avant la mise en ligne :** quota des Edge Functions, sauvegardes de l'offre gratuite Supabase, conditions commerciales de Cloudflare.

## 4. Fonctionnement des 5 fonctionnalités

### Installation et mode hors ligne

- `vite-plugin-pwa` crée les fichiers d'installation et garde tout le site sur l'appareil, avec la liste des villes. Les réglages sont dans `vite.config.ts`.
- Une nouvelle version se télécharge en arrière-plan. Elle remplace l'ancienne seulement après un accord, ou quand l'application est fermée puis rouverte.
- **Guide d'installation** (`/installer`, dossier `src/features/install/`) : il montre les étapes selon le téléphone et le navigateur. Sur Android avec Chrome, un bouton ouvre directement l'installation, si Chrome la propose.
- Dans les autres navigateurs, le guide donne le lien à ouvrir dans Safari ou Chrome. C'est aussi le cas du navigateur de Samsung : des installations y sont bloquées ou signalées comme dangereuses ([rapport d'avril 2026](https://intercom.help/progressier/en/articles/14648382-pwa-installation-on-samsung-internet-is-currently-broken)).
- Les mots des menus viennent de l'aide d'[Apple](https://support.apple.com/fr-fr/guide/iphone/iphea86e5236/ios) et de [Google](https://support.google.com/chrome/answer/9658361?hl=fr), lues le 1er janvier 2027. À relire à chaque nouvelle version d'iOS.
- **Téléphones anciens :** avant iOS 16.4, le guide dit que les rappels ne marcheront pas et propose le calendrier. Avant iOS 15.4 ou Chrome 92, l'application ne peut pas s'ouvrir : `public/rescue.js` l'explique à la place d'une page vide.
- **Icône provisoire, en attendant le logo.** À remplacer ensemble dans `public/` : `icon.svg`, `icon-192.png`, `icon-512.png` et `apple-touch-icon.png` (180 px, pour l'iPhone).

### F1. Horaires et rappels

- La ville est choisie dans une liste intégrée à l'application. Les horaires sont calculés sur l'appareil.
- La ville et les réglages restent sur l'appareil.
- La liste est un fichier de notre site, chargé en entier : la recherche se fait sur l'appareil.
- Le pays s'affiche à côté de la ville, sauf pour les codes `IL` et `EH`, un sujet sensible : seul le nom de la ville apparaît.
- **Méthode de calcul : à valider par le relecteur religieux avant l'ouverture.** Réglage provisoire : Fajr et Isha à 18°, suhoor 10 minutes avant le Fajr, Asr à l'ombre simple. Il se change à un seul endroit, `PROVISIONAL_SETTINGS` dans `prayerTimes.ts`.
- Méthodes proposées : 12°, 15°, 18°, Algérie (18° et 17°), Maroc (19° et 17°), Tunisie (18°). Les angles des pays viennent de la liste publiée par Aladhan et restent à valider.
- L'appareil n'enregistre que les réglages changés. Une nouvelle méthode d'origine s'applique donc à ceux qui n'ont pas choisi la leur.
- **Premier jour du Ramadan : à confirmer.** La page « Mois » montre 30 jours à partir du 8 février 2027, la date annoncée. Elle se change à un seul endroit, `RAMADAN_START` dans `ramadan.ts`.
- Quand le soleil ne se lève pas ou ne se couche pas (grand Nord), il n'y a pas d'horaires : l'écran l'explique.
- La mention « Villes : GeoNames » et le lien vers la licence sont obligatoires dans l'application.
- Pour les rappels, l'appareil envoie seulement une liste d'heures d'envoi, jamais la ville.
- Toutes les minutes, une tâche planifiée cherche les rappels à envoyer. Elle n'appelle la fonction d'envoi que s'il y en a.
- L'application recalcule la liste à chaque ouverture et à chaque changement de réglage.
- **Secours :** le bouton « Ajouter au calendrier » de la page « Mois » crée un fichier `.ics` sur l'appareil, avec la fin du suhoor (alerte 30 minutes avant) et l'iftar (alerte à l'heure). Le fichier est téléchargé, sauf dans l'application installée sur iPhone : un téléchargement y bloque l'écran, donc elle ouvre le menu de partage. Essayé sur téléphone le 31 décembre 2026.

**Notifications, première étape.** Dans les réglages, une personne connectée active les notifications sur son appareil et s'envoie un essai. Le téléphone demande l'autorisation après cette explication, jamais au premier écran.

- `public/notifications.js`, ajouté au service worker, affiche le message et ouvre la bonne page après un appui.
- Le navigateur donne une adresse d'envoi chez Google, Apple, Mozilla ou Microsoft. Elle est gardée dans `push_subscriptions`, 10 appareils au plus par personne. La base refuse toute autre adresse : sinon, notre serveur pourrait être utilisé pour contacter un autre site.
- Le message est chiffré pour cet appareil seulement : Google et Apple ne peuvent pas le lire. Le code est dans `supabase/functions/_shared/webPush.ts`, sans dépendance, et comparé à l'exemple de la norme RFC 8291.
- Désactiver, se déconnecter ou supprimer le compte désinscrit d'abord l'appareil dans le navigateur : il ne reçoit plus rien, même sans Internet. L'adresse restée dans la base est effacée au plus tard à l'envoi suivant.
- Un téléphone prêté passe à la personne qui active les notifications dessus.

**Limites acceptées :** un rappel peut arriver en retard. Sur iPhone, il faut iOS 16.4 ou plus et l'application sur l'écran d'accueil.

### F2. Contenu du jour

- Les contenus sont en base et corrigibles sans remettre l'application en ligne.
- La base refuse de publier un contenu sans source, sans date de validation et, pour un hadith, sans degré.
- Modifier un texte validé demande une nouvelle date de validation, sinon la base refuse.
- Une fiche avec une date de publication future reste cachée jusqu'à cette date.
- Dans le dépôt public, on ne met que des contenus d'exemple fictifs et signalés comme tels.
- La fiche affichée dépend du jour dans la ville et du premier jour choisi dans les réglages. Sans ville, c'est le jour de l'appareil. Elle change à minuit, comme la page « Mois ».
- L'application refuse d'afficher une fiche incomplète : jamais de hadith sans source ni degré.
- Une fiche lue est copiée sur l'appareil et reste visible hors ligne. Au retour d'Internet, la base fait foi : une correction remplace la copie, une fiche retirée l'efface.
- **Import des fiches relues :** une ligne par jour dans un tableur, avec les colonnes de `scripts/example-contents.csv`. L'enregistrer dans `contenus/fiches.csv` (CSV UTF-8), lancer `npm run contents:prepare`, puis coller `contenus/import.sql` dans « SQL Editor » sur le site de Supabase. Aucune clé secrète n'est nécessaire.
- La commande refuse tout le fichier si une fiche est incomplète, et dit ce qui manque. La base compare ensuite l'empreinte des textes reçus à celle du fichier : si un seul caractère change, rien n'est enregistré.
- Git ignore le dossier `contenus/` et tous les fichiers CSV, sauf l'exemple.
- Sous la fiche, « Signaler une erreur » envoie un message à l'équipe, sans compte. L'équipe lit la table `content_reports` sur le site de Supabase.

### F3. Groupe familial et objectifs

- Un groupe a un propriétaire et jusqu'à 6 membres.
- **Écran « Ma famille »** (`/famille`) : sans compte ou sans accord, il mène à `/reglages#compte`. Sans groupe, il permet d'en créer un. Sinon, il montre les membres et les places restantes.
- La liste est relue à chaque ouverture de l'écran. Hors ligne, l'application garde la dernière liste seulement tant qu'elle reste ouverte.
- Si la réponse se perd pendant la création, l'application relit le groupe : il n'est jamais créé deux fois.
- **Inviter :** seul le propriétaire crée un lien. Le menu de partage du téléphone s'ouvre aussitôt ; le lien peut aussi être copié. « Annuler les liens » arrête tous les liens encore valables, sans retirer de membre.
- **Rejoindre** (`/rejoindre#jeton`) : la page montre le nom du groupe et qui invite. La connexion et l'accord se font sur cette même page.
- **Jeton :** il est placé après « # », donc le navigateur ne l'envoie ni à l'hébergeur ni à Google. Il reste sur l'appareil jusqu'à l'arrivée dans le groupe, ou jusqu'à un refus.
- **Partir :** un membre part quand il veut, même sans accord actif. Le propriétaire doit d'abord donner le groupe à un autre membre, ou le supprimer.
- **Retirer un membre :** seul le propriétaire le peut. Cela annule aussi les liens d'invitation, sinon la personne pourrait revenir avec un ancien lien.
- Après un départ, la personne ne voit plus rien du groupe. Ses parts terminées restent, sans nom, et les autres redeviennent libres. Son avancée dans les objectifs communs est effacée. Ses objectifs personnels ne changent pas.
- Chaque membre garde sa ville et sa date de début : il n'y a pas d'horaire commun au groupe.
- Un objectif de lecture est découpé en parts, par exemple 30 juz. Chacun prend des parts et les coche.
- **Plan de lecture** (`src/features/goals/readingPlan.ts`) : ce qui reste à lire est réparti en parts entières sur les jours qui restent, et recalculé chaque jour. S'il y a un reste, les premiers jours en prennent un de plus. La part du jour ne change pas pendant qu'on lit.
- Le plan ne donne jamais de « retard » : les écrans montrent seulement ce qu'il reste à lire, sans reproche.
- **Écran « Mes objectifs »** (`/objectifs`) : les objectifs personnels. On les compte en juz ou en pages. Le nombre de pages est à écrire, car il dépend de l'édition.
- L'écran « Aujourd'hui » montre la part du jour de chaque objectif en cours, avec un bouton pour la noter en un geste. Il y mène aussi, car la barre du bas n'a pas la place pour un cinquième écran.
- L'avancée notée est le total lu dans la journée : la noter deux fois ne compte pas double, et on peut la corriger le jour même.
- Un objectif est terminé quand tout est lu. Après la date de fin, on peut le prolonger.
- **Écran « Objectif commun »** (`/objectif-commun`, ouvert depuis « Ma famille ») : il demande seulement un groupe. Un objectif est gratuit, le Premium et l'essai en permettent plusieurs. Une lecture commune se compte en juz, 30 au plus : une part est un juz.
- Il s'ouvre sur « Mes parts » si j'en ai, sinon sur toutes. Chaque part montre qui l'a prise et si elle est lue. Seul le total du groupe est affiché, jamais celui d'une personne.
- Il se relit toutes les 30 secondes. Si deux personnes prennent la même part, la base garde la première, et l'autre est prévenue.
- Une part lue ne se rend pas : il faut d'abord la décocher.
- **Après l'essai :** un seul objectif commun reste modifiable, au départ le plus ancien. Le propriétaire peut en choisir un autre, et changer d'avis. Les autres se lisent seulement, avec leurs parts. Si le Premium revient, tous redeviennent modifiables.
- Une part libre n'a pas de ligne en base. La prendre crée la ligne, la rendre l'efface.
- Seul le propriétaire du groupe crée, modifie et supprime les objectifs communs. Les membres prennent des parts et notent leur avancée.
- Le recalcul du plan est une fonction pure, testée sans base de données.

### F4. Planning de l'iftar

- Un repas par jour et par groupe : cuisinier, menu, notes, plus une liste de courses.
- **Écran « Planning de l'iftar »** (`/iftar`) : une semaine à la fois, du lundi au dimanche, pendant les 30 jours du Ramadan. On y va depuis « Ma famille ». Les notes ne sont pas encore à l'écran.
- L'écran relit le planning à l'ouverture, au retour dans l'application, puis toutes les 30 secondes. C'est plus simple qu'une connexion permanente, et suffisant pour un planning.
- Seuls les champs changés sont envoyés : si un proche choisit le menu et un autre le cuisinier, les deux choix restent. Pour un même champ, le dernier enregistré compte.
- Tous les membres remplissent le planning et la liste, pas seulement le propriétaire.
- Seul un membre du groupe peut être cuisinier. S'il part, le repas reste, sans cuisinier.
- **Écran « Liste de courses »** (`/courses`) : un champ pour ajouter, une case par article, et « Retirer ». Ce qui reste à acheter est en haut, ce qui est coché passe en bas. La quantité s'écrit avec le nom de l'article.
- L'écran relit la liste toutes les 10 secondes. Cocher ne change qu'un seul article, donc deux personnes peuvent cocher en même temps.
- Hors ligne, la dernière liste reste visible tant que l'écran est ouvert. Un changement non enregistré est signalé sous l'article.
- La date d'un article coché vient du serveur. Si deux personnes cochent en même temps, la première compte.
- Réservé au Premium et à l'essai. La base le vérifie à chaque écriture avec `private.can_edit_iftar`. Ensuite, les données existantes restent conservées et visibles, mais ne sont plus modifiables.

### F5. Cartes à partager

- Image créée sur l'appareil, puis envoyée avec le menu de partage du téléphone. L'application lui donne l'image seule, sans texte ni lien à côté.
- Si ce menu n'est pas disponible ou refuse l'image, elle est téléchargée. Exception : l'application installée sur iPhone ne télécharge jamais, car l'écran y reste bloqué.
- L'image contient seulement le texte du jour, sa source, le nom et l'adresse de l'application, et le prénom si la personne l'écrit. Ce prénom est vide au départ, jamais lu dans le compte et jamais enregistré.
- Aucune image n'est stockée sur nos serveurs.
- Deux formats : story (1080 × 1920) et carré (1080 × 1080). La source est toujours écrite, avec le degré pour un hadith.
- Police : Amiri (paquet `@fontsource/amiri`, licence libre OFL). Elle est livrée avec le site et gardée sur l'appareil : l'arabe a les mêmes lettres partout, même sans Internet.
- Les lettres rétrécissent si le texte est long. S'il ne tient toujours pas, un message le dit : un texte n'est jamais coupé.
- Le modèle (couleurs, tailles, soleil) est provisoire. Il est dans `src/features/share-cards/drawCard.ts`.

## 5. Modèle de données

Les noms techniques sont en anglais. Toutes les dates sont stockées en UTC.

| Table | Contenu principal | Qui peut lire |
|---|---|---|
| `profiles` | `id`, `display_name`, `created_at` | Soi-même et les membres du même groupe |
| `consents` | `user_id`, `type`, `version`, `granted_at`, `withdrawn_at` | Soi-même |
| `families` | `id`, `name`, `owner_id`, `trial_ends_at` | Membres |
| `family_members` | `family_id`, `user_id`, `joined_at` | Membres |
| `invitations` | `family_id`, `token_hash`, `expires_at`, `revoked_at` | Propriétaire, sans le jeton |
| `goals` | `id`, `family_id` ou `user_id`, `type`, `title`, `target`, `start_date`, `end_date`, `is_active` | Propriétaire de l'objectif, ou membres |
| `goal_parts` | `goal_id`, `part_number`, `assigned_to`, `completed_at` | Comme l'objectif |
| `goal_progress` | `goal_id`, `user_id`, `date`, `amount` | Comme l'objectif |
| `iftar_meals` | `family_id`, `date`, `cook_id`, `menu`, `notes` | Membres |
| `shopping_items` | `id`, `family_id`, `label`, `quantity`, `checked_at` | Membres |
| `daily_contents` | `day_number`, `verse_ref`, `verse_text` (arabe), `verse_translation`, `hadith_text`, `hadith_source`, `hadith_grade`, `explanation`, `action`, `validated_at`, `published_at` | Tout le monde, si publié |
| `content_reports` | `day_number`, `message`, `created_at` | Équipe uniquement |
| `subscriptions` | `family_id`, `payer_id`, `stripe_customer_id`, `stripe_subscription_id`, `status`, `current_period_end` | Payeur ; les membres voient seulement l'état Premium |
| `payment_events` | `stripe_event_id`, `type`, `processed_at` | Serveur uniquement |
| `push_subscriptions` | `user_id`, `endpoint`, `public_key`, `auth_key` | Serveur et soi-même |
| `scheduled_reminders` | `user_id`, `send_at`, `type`, `sent_at` | Serveur et soi-même |

### Règles garanties par la base

- Un accord garde sa version et sa date. Un retrait est daté par le serveur et ne s'annule pas : redonner son accord ajoute une ligne.
- Un objectif appartient à une personne **ou** à un groupe, jamais aux deux.
- 6 membres maximum par groupe, même si deux personnes rejoignent en même temps.
- Le propriétaire est noté dans `families.owner_id` et doit être membre du groupe. Il ne peut donc ni partir ni supprimer son compte sans transférer ou supprimer le groupe.
- Sans Premium, un seul objectif commun est modifiable : celui marqué `is_active`, au départ le premier créé. On ne peut pas en créer d'autre. Après un essai, les autres restent visibles, en lecture seule.
- Un objectif personnel ne peut pas devenir commun, ni l'inverse.
- Une part n'est jamais prise deux fois. Quand un compte est supprimé, ses parts terminées restent, sans nom, et les autres redeviennent libres.
- Un seul essai par propriétaire, même s'il crée un autre groupe. Un seul aussi par groupe : sinon, donner le groupe relancerait l'essai.
- Qui a déjà fait un essai est noté dans `private.trials`, invisible depuis l'application. Cette trace est effacée avec le compte.
- Une personne appartient à un seul groupe en V1.
- « Télécharger mes données », dans les réglages, donne un fichier avec tout ce qui est lié à la personne. Il marche aussi sans accord actif. Il ne contient rien sur les proches : ni leurs prénoms, ni leurs lectures, ni les notes des repas, que tout le groupe écrit.
- **Nouvelle table liée à une personne :** l'ajouter à `export_my_data()`. Un test de la base échoue si elle est oubliée.
- « Supprimer mon compte », dans les réglages, efface le compte et toutes ses traces, journal des connexions compris. Un test cherche la personne dans chaque table après la suppression.
- Ce qui a été fait pour le groupe reste, sans nom : parts lues, menus et courses. Le propriétaire doit d'abord donner le groupe ou le supprimer.
- **Donnée gardée sans lien avec le compte :** l'ajouter à `private.erase_account()`.
- Les rappels envoyés sont effacés après 7 jours.

### État Premium

Un groupe est Premium si l'une de ces conditions est vraie :

- `trial_ends_at` est dans le futur
- son abonnement est actif

**Essai :** sans carte bancaire. À la fin, rien n'est prélevé et le groupe redevient gratuit. C'est plus simple, plus honnête, et l'application peut sortir même si le compte de paiement n'est pas encore prêt.

L'écran « Ma famille » montre l'essai (`src/features/billing/`). Tous les membres voient la date de fin, seul le propriétaire le commence. L'affichage utilise `premiumState`, une fonction pure ; la base refait le calcul avec `private.is_premium` avant chaque action réservée.

## 6. API

### Accès direct aux données

L'application lit et écrit avec le client Supabase. Les droits sont vérifiés par les règles RLS de chaque table.

### Fonctions en base (opérations sensibles)

| Fonction | Rôle |
|---|---|
| `create_family(name)` | Avec un accord actif : crée le groupe et ajoute le propriétaire |
| `start_trial(family_id)` | Propriétaire seulement, avec un accord actif : commence l'essai, une seule fois. Retourne la date de fin |
| `create_invitation(family_id)` | Propriétaire seulement : crée un lien et retourne le jeton une seule fois |
| `revoke_invitation(invitation_id)` | Propriétaire seulement : annule un lien |
| `preview_invitation(token)` | Montre seulement le nom du groupe et de la personne qui invite |
| `accept_invitation(token)` | Vérifie le lien, l'accord et la limite, puis ajoute le membre |
| `leave_family(family_id)` | Membre : quitte le groupe. Refusé au propriétaire |
| `remove_member(family_id, user_id)` | Propriétaire seulement : retire un membre et annule les liens |
| `transfer_family(family_id, new_owner_id)` | Propriétaire seulement : donne le groupe à un autre membre |
| `delete_family(family_id)` | Propriétaire seulement : supprime le groupe et tout ce qu'il contient |
| `set_active_goal(goal_id)` | Propriétaire seulement : choisit l'objectif modifiable en version gratuite |
| `export_my_data()` | Retourne les données de la personne, et rien sur ses proches |
| `delete_my_account()` | Supprime son propre compte et toutes ses traces. Refusé au propriétaire d'un groupe |
| `cancel_sign_up()` | Refus de l'accord : efface son propre compte, seulement s'il n'a pas encore de profil |
| `save_push_subscription(endpoint, public_key, auth_key)` | Inscrit l'appareil pour les notifications, avec un accord actif |
| `report_content(day_number, message)` | Sans compte : signale une erreur dans une fiche publiée |

### Edge Functions (secrets ou services externes)

| Fonction | Protection | Rôle |
|---|---|---|
| `create-checkout` | Utilisateur connecté, membre du groupe | Ouvre la page de paiement Stripe |
| `customer-portal` | Payeur uniquement | Factures, carte et résiliation |
| `stripe-webhook` | Signature Stripe vérifiée | Met à jour l'abonnement |
| `notifications` | Utilisateur connecté, ses propres appareils | Donne la clé publique d'envoi et envoie une notification d'essai |
| `send-reminders` | Secret interne | Envoie les notifications dues |
| `delete-account` | Utilisateur connecté, confirmation | Supprime le compte et traite l'abonnement en cours |

**Webhooks :** chaque événement est enregistré par son identifiant et traité une seule fois. Seul Stripe peut activer un abonnement, jamais le navigateur.

**Erreurs :** format commun `{ "code": "FAMILY_FULL", "message": "..." }`. Les messages techniques ne sont jamais montrés à l'utilisateur. En base, `private.fail(code, message)` crée une erreur de ce format.

## 7. Authentification

- **Sans compte :** horaires, contenu du jour et cartes.
- **Avec compte :** groupe, objectifs synchronisés, rappels et Premium.
- **Au lancement :** connexion avec Google ou avec un code reçu par e-mail. Aucun mot de passe à gérer.
- **Consentement :** demandé avant l'enregistrement de données liées à la pratique religieuse. Il peut être retiré.
- **Âge :** l'utilisateur déclare avoir au moins 15 ans.

### Connexion avec Google

Le bouton est dans l'écran « Réglages », partie « Compte ».

- Google renvoie un code à usage unique (PKCE). Ce code est inutile sans une clé gardée sur l'appareil. Il est lu dès l'ouverture : changer d'écran juste après ne perd pas la connexion.
- Google ramène toujours à « Réglages ». Si une invitation attend sur l'appareil, la personne est aussitôt ramenée à cette invitation.
- La session reste sur l'appareil et se renouvelle seule. On reste connecté après avoir fermé l'application, même hors ligne.
- « Se déconnecter » concerne cet appareil seulement et marche hors ligne.
- Si le serveur ne répond pas en 10 secondes, l'application dit qu'elle ne peut pas vérifier le compte. Elle ne dit pas que la personne est déconnectée.

### Première connexion

Juste après Google, l'écran « Réglages » demande le prénom, l'âge et l'accord. Rien n'est coché d'avance.

- **Accepter :** l'accord est enregistré d'abord, puis le prénom. Il n'y a donc jamais de prénom sans accord.
- **Refuser :** `cancel_sign_up()` efface le compte que Google vient de créer, puis l'appareil est déconnecté.
- **Retirer l'accord :** possible à tout moment au même endroit. Le prénom et la preuve de l'accord restent jusqu'à la suppression du compte.
- **Âge :** la base ne garde pas l'âge. La déclaration « au moins 15 ans » fait partie du texte accepté.
- **Changer le texte** de `ConsentForm.tsx` : changer aussi la version dans `profile.ts`. L'accord est alors demandé à nouveau.
- **Règle :** groupe, objectifs, repas et rappels n'enregistrent rien sans un accord actif. Pour le groupe, la base le vérifie avec `private.require_consent()`. Pour les objectifs, les repas et les courses, une règle RLS le vérifie avec `private.has_consent()` ; sans accord, on peut encore les lire et les effacer. Retirer son accord efface aussi les appareils inscrits aux notifications. À faire encore pour les heures de rappel.

**À faire avant l'ouverture :** faire relire le texte de l'accord. Il est provisoire.

**Limites :**

- Une personne qui ferme l'écran sans répondre garde un compte vide, avec ce que Google a transmis. Prévoir un nettoyage de ces comptes.
- Le journal des connexions gardé dans la base est effacé avec le compte. **À vérifier en ligne :** les journaux techniques de Supabase, hors de la base, peuvent garder l'e-mail un moment. Cette durée est à écrire dans la page de confidentialité.

### Connexion par e-mail

L'offre intégrée de Supabase ne suffit pas pour envoyer des codes de connexion. Il faut un service d'envoi externe et un nom de domaine, soit environ 10 € par an.

**Pourquoi ne pas garder Google seul :** cela exclurait les personnes sans compte Google, notamment des grands-parents.

**Prérequis :** acheter le nom de domaine et choisir le service d'envoi avant de développer cette connexion.

**Navigateurs intégrés :** Google peut refuser la connexion dans le navigateur interne d'Instagram ou de TikTok. L'application y remplace le bouton Google par une consigne et un lien à copier, pour ouvrir la page dans Safari ou Chrome. Elle reconnaît ces navigateurs à leur nom (`src/lib/inAppBrowser.ts`).

**Avant l'App Store :** vérifier les règles d'Apple sur la connexion avec un service tiers.

## 8. Sécurité et vie privée

### Droits

- RLS activé sur toutes les tables, accès refusé par défaut. La première migration retire les droits que Supabase donne d'office : chaque table et chaque fonction doit ensuite ouvrir les siens (`grant`).
- Chaque table a des tests : membre, non-membre, visiteur sans compte.
- La clé d'administration Supabase n'est utilisée que dans les Edge Functions.
- Les fonctions en base à droits élevés vérifient l'utilisateur et fixent leur `search_path`.

### Secrets

- Le dépôt est public : aucun secret, aucune donnée réelle, aucune sauvegarde dedans.
- Secrets stockés dans Supabase et GitHub Actions uniquement.
- `PUSH_KEYS` : les clés d'envoi des notifications, créées par `scripts/create-push-keys.ts`. Chaque base a les siennes. Les changer oblige chaque personne à activer à nouveau les notifications.
- `.env.example` ne contient que des noms et des valeurs fictives.
- Les variables `VITE_*` sont visibles par tous : jamais de secret dedans.

### Application

- Invitations : jeton aléatoire d'au moins 128 bits, stocké sous forme d'empreinte, valable 7 jours, révocable.
- Un même lien d'invitation sert à plusieurs personnes, jusqu'à 6 membres.
- Limitation du nombre d'essais sur les invitations, les signalements et le paiement.
- Invitations : après 10 liens refusés, une heure de blocage. On garde seulement une empreinte du compte ou de l'adresse IP, effacée au premier essai qui suit cette heure. Vérifié en ligne le 1er janvier 2027 : l'adresse IP reçue est bien celle du visiteur.
- Signalements : 10 par heure, avec la même sorte d'empreinte temporaire. Le signalement gardé ne dit pas de qui il vient.
- Politique de sécurité du contenu (CSP) stricte, aucun script publicitaire. Le navigateur charge seulement les fichiers du site et parle seulement à la base. Aucun autre site ne peut afficher l'application dans une de ses pages.
- Ces règles sont dans `scripts/security-headers.ts`. La construction en fait un fichier `_headers`, lu par Cloudflare, avec l'adresse exacte de la base (`VITE_SUPABASE_URL`). Les tests de parcours tournent avec ces règles, mais pas `npm run dev`.
- Un nouveau service extérieur (paiement, images, police) doit être ajouté dans ce fichier, sinon le navigateur le bloque.
- Textes des utilisateurs toujours affichés comme du texte, jamais comme du HTML.

### Données personnelles

- Pas de position, de ville ni de date de naissance sur nos serveurs.
- Notifications neutres : aucun détail familial sur l'écran verrouillé.
- Journaux sans nom, e-mail, jeton ni contenu des objectifs.
- Mesure d'usage limitée à des compteurs calculés depuis la base, sans outil de suivi publicitaire.
- Une analyse d'impact (AIPD) est à faire avant l'ouverture, car la religion est une donnée sensible.

### Sauvegardes

- Export chiffré de la base chaque jour pendant le Ramadan, conservé hors du dépôt.
- Jamais dans les fichiers produits par GitHub Actions : ceux d'un dépôt public peuvent être téléchargés par d'autres.
- Une restauration complète est testée avant l'ouverture.

## 9. Environnements et livraison

| Environnement | Base | Usage |
|---|---|---|
| Local | Supabase local, avec Docker | Développement et tests |
| Test | Projet Supabase de test | Vérification avant mise en ligne |
| Public | Projet Supabase public | Utilisateurs réels |

- Chaque changement de base est une migration versionnée.
- Une PR doit passer lint, types, tests, build et scans avant fusion.
- La mise en ligne publique demande une validation manuelle.
- Retour arrière : remise de la version précédente de l'application. Les migrations restent compatibles avec elle.

### Version de test

Cloudflare reconstruit et met en ligne la version de test après chaque fusion sur `main`. Elle est ouverte à toute personne qui a le lien, mais les moteurs de recherche ont pour consigne de ne pas l'afficher (`scripts/security-headers.ts`).

La clé de mise en ligne est créée et gardée par Cloudflare : elle n'est ni dans le dépôt, ni dans GitHub. Les réglages suivants se font sur le site de Cloudflare :

| Réglage | Valeur |
|---|---|
| Nom du projet | `ramadan-en-famille-test`, comme dans `wrangler.jsonc` |
| Dépôt autorisé | Celui-ci seulement |
| Branche | `main` ; mise en ligne des autres branches désactivée |
| Commande de construction | `npm run build` |
| Commande de mise en ligne | `npx wrangler@4.177.0 deploy` |
| Variable de construction `VITE_SUPABASE_URL` | Adresse du projet Supabase de test |
| Variable de construction `VITE_SUPABASE_PUBLISHABLE_KEY` | Clé publique du projet de test (`sb_publishable_...`) |

- **Fichier manquant :** pendant une mise en ligne, une page peut demander un fichier de l'ancienne version. Le petit programme `worker/index.ts`, lancé par Cloudflare, répond alors « introuvable » (404) au lieu de la page d'accueil. `public/rescue.js` recharge la page une fois, puis affiche un message avec un bouton. Les pages comme `/mois` ouvrent toujours l'application.
- L'outil `wrangler` n'est pas une dépendance du projet : il sert seulement chez Cloudflare, avec une version fixe à mettre à jour à la main.
- La version de Node.js vient de `.node-version`.
- Une future adresse publique, avec son propre nom de domaine, ne sera pas cachée des moteurs de recherche.

### Base de test

L'application lit la base dont l'adresse est donnée pendant sa construction. Le projet Cloudflare de test connaît seulement la base de test. La version publique aura son propre projet Cloudflare et sa propre base.

- Une clé secrète mise à la place de la clé publique arrête la construction.
- Les tests automatiques utilisent une fausse adresse ou la base locale, jamais une base en ligne.
- Si la base ne répond pas en 10 secondes, l'écran « Aujourd'hui » l'indique et propose de réessayer. Les horaires n'en dépendent pas. Pendant le Ramadan, ce message ne s'affiche que si la fiche du jour manque sur l'appareil.

Supabase installe les nouvelles migrations après chaque fusion sur `main`. Aucune table n'est créée ou modifiée à la main sur le site. Réglages du projet de test, dans « Project Settings » puis « Integrations », partie GitHub :

| Réglage | Valeur |
|---|---|
| Dépôt | Celui-ci |
| Working directory | `.` |
| Deploy to production | Activé, branche `main`. Ici, « production » veut dire la base de test |
| Automatic branching | Désactivé : offre payante |

La même opération met en ligne les Edge Functions écrites dans `supabase/config.jsonc`. Leurs secrets se collent sur le site de Supabase, dans « Edge Functions » puis « Secrets » :

| Secret | Valeur |
|---|---|
| `PUSH_KEYS` | Le résultat de `scripts/create-push-keys.ts` |

Réglages de la connexion Google. L'identifiant et le secret Google se collent directement dans Supabase, jamais dans le dépôt.

| Où | Réglage | Valeur |
|---|---|---|
| Google, client « Application Web » | URI de redirection autorisé | L'adresse « Callback URL » donnée par Supabase |
| Google, « Audience » | Type et état | Externe, « En production » |
| Supabase, « Sign In / Providers » | Google | Activé, avec l'identifiant et le secret |
| Supabase, « URL Configuration » | Site URL | L'adresse de l'application |
| Supabase, « URL Configuration » | Redirect URLs | L'adresse de l'application suivie de `/reglages` |

La base locale n'a pas d'accès Google : le bouton y mène à une page d'erreur de Supabase. Les tests de parcours utilisent une fausse page Google.

## 10. Coûts prévus

| Poste | Coût |
|---|---|
| Hébergement, base et connexion Google | 0 € au départ |
| Nom de domaine | Environ 10 € par an |
| Stripe | Pas d'abonnement prévu, frais sur chaque paiement à vérifier |
| App Store, plus tard | 99 $ par an |
| Google Play, plus tard | 25 $ une fois |

**Important pour les stores :** vendre un abonnement numérique dans une application mobile impose en général le système de paiement d'Apple ou de Google. Ce travail est hors V1.

## 11. Décisions validées

1. Connexion avec Google ou par e-mail, avec un nom de domaine à environ 10 € par an.
2. Essai de 7 jours sans carte bancaire.
3. Une personne appartient à un seul groupe familial en V1.

## 12. Risques techniques à tester en premier

1. Rappels sur un vrai iPhone et un vrai Android.
2. Connexion Google depuis un lien WhatsApp, Instagram et TikTok.
3. Isolation entre deux familles.
4. Partage d'une carte avec du texte arabe.

## 13. Sources

- [Vercel : usage non commercial de l'offre Hobby](https://vercel.com/docs/limits/fair-use-guidelines)
- [Supabase : tarifs et limites](https://supabase.com/pricing)
- [Supabase : mise en pause des projets](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Supabase : envoi d'e-mails](https://supabase.com/docs/guides/auth/auth-smtp)
- [Cloudflare : fichiers statiques](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations)
- [Adhan JS](https://github.com/batoulapps/adhan-js)
- [Notifications web sur iPhone](https://documentation.onesignal.com/docs/en/web-push-for-ios)
- [Notifications web : chiffrement (RFC 8291)](https://www.rfc-editor.org/rfc/rfc8291) et [signature (RFC 8292)](https://www.rfc-editor.org/rfc/rfc8292)
- [Supabase : mise en ligne depuis GitHub](https://supabase.com/docs/guides/deployment/branching/github-integration)
