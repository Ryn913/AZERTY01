# PRD : Ramadan en famille

- **Statut :** validé
- **Date :** 30 décembre 2026
- **Lancement visé :** 5 février 2027, avant le premier jour de jeûne annoncé par le CFCM (lundi 8 février 2027)

Les points marqués **[À confirmer]** sont des hypothèses, pas des décisions.

## 1. Problème

Pendant le Ramadan, une famille organise beaucoup de choses en même temps : lecture du Coran, repas, courses, encouragements, parfois entre plusieurs villes ou pays. Aujourd'hui, elle jongle entre une application d'horaires, un groupe WhatsApp et des listes sur papier.

**Conséquences supposées [À confirmer par 10 entretiens] :**

- Les objectifs communs sont oubliés après quelques jours.
- L'organisation de l'iftar repose souvent sur une seule personne.
- Les proches éloignés se sentent à l'écart.

## 2. Cible

**Deux cibles, à égalité (décidé) :**

- **Le parent qui organise le foyer**, en France. Il s'occupe des repas, des courses et de la motivation de tous.
- **La famille séparée par la distance :** étudiants, proches dans une autre ville ou un autre pays, qui veulent avancer ensemble.

Dans les deux cas, une personne crée le groupe, invite les autres sur WhatsApp et paie l'abonnement.

**Conséquence :** le même groupe doit marcher avec des villes, des horaires et des dates de début différents selon les membres.

**Membres invités :** conjoint, adolescents de 15 ans et plus, grands-parents.

**Pas visés par la V1 :** comptes pour enfants de moins de 15 ans, mosquées, écoles.

## 3. Promesse

> Ce Ramadan, avancez ensemble.

Un seul endroit pour l'objectif de la famille, l'iftar et un contenu fiable chaque jour, sans classement ni culpabilité.

### Alternatives existantes

D'après leurs fiches publiques, sans test des applications :

| Alternative | Ce qu'elle propose déjà |
|---|---|
| Halalyouneed | Groupe familial jusqu'à 6 personnes, suivi des prières, mode Ramadan |
| Khatma.eu | Partage du Coran entre proches, sur le web, gratuit et sans publicité |
| Quran Club, HaTeam, Sawab | Lecture du Coran en groupe |
| Muslim Pro | Application généraliste avec offre Premium |
| WhatsApp | Déjà installé, gratuit, utilisé par toute la famille |

**Conclusion :** ni le groupe familial ni la lecture partagée ne sont uniques. La différence doit venir de la combinaison objectif commun, iftar et contenu validé, en français et très simple.

## 4. Parcours utilisateur

### Le parent qui organise

1. Il découvre l'application par une vidéo, une carte partagée ou un proche.
2. Il choisit sa ville et voit tout de suite ses horaires, sans compte.
3. Il lit le contenu du jour.
4. Il crée un compte et un groupe familial.
5. Il commence l'essai de 7 jours et choisit un objectif commun, par exemple finir le Coran.
6. Il envoie le lien d'invitation sur WhatsApp.
7. Il organise les iftars de la semaine.
8. Il s'abonne. Sinon, il garde les horaires, le contenu du jour et les cartes, et voit encore ses objectifs sans pouvoir les modifier.

### Le proche invité

1. Il reçoit le lien et voit qui l'invite.
2. Il crée son compte et rejoint le groupe.
3. Il choisit sa part de l'objectif et coche son avancée.
4. Il voit l'avancée commune et encourage les autres.

## 5. MVP : 5 fonctionnalités

### F1. Horaires et rappels (gratuit)

- Horaires du jour et du mois selon la ville
- Choix de la méthode de calcul et réglage en minutes
- Début du Ramadan modifiable d'un jour
- Rappels suhoor, iftar et prières, chacun désactivable

**Accepté si :** les horaires de 5 villes correspondent à la méthode validée, et les rappels arrivent sur un vrai iPhone et un vrai Android.

**Limite connue :** sur iPhone, les notifications d'une application web demandent iOS 16.4 ou plus et son ajout à l'écran d'accueil. Un export vers le calendrier du téléphone est prévu en secours [À confirmer].

### F2. Contenu du jour (gratuit)

- Un verset, un hadith, une explication d'une minute, une action concrète
- Source et degré du hadith toujours visibles
- Signalement d'une erreur

**Accepté si :** chaque contenu publié a été validé par une personne formée et ses droits d'utilisation sont vérifiés.

### F3. Groupe familial et objectifs (objectifs en Premium)

- Groupe privé jusqu'à 6 personnes, invitation par lien qui expire
- Objectifs personnels, privés par défaut
- Objectifs communs, gérés par le propriétaire du groupe
- Plan de lecture recalculé en cas de retard

**Accepté si :** une personne extérieure ne peut rien voir, et il n'existe aucun classement entre les membres.

### F4. Planning de l'iftar (Premium)

- Qui cuisine, quel menu, quelles courses
- Liste partagée à cocher

**Accepté si :** toute la famille voit les changements, et rien n'est supprimé à la fin de l'essai.

### F5. Cartes à partager (gratuit)

- Image du verset ou du hadith du jour, pour WhatsApp et les stories
- Prénom facultatif, lien discret vers l'application

**Accepté si :** la carte se partage en 2 gestes et ne montre aucune information familiale sans accord.

### Socle nécessaire

Ce ne sont pas des fonctionnalités pour l'utilisateur, mais elles demandent du travail :

- Compte, consentement, export et suppression des données
- Paiement, essai et résiliation
- Pages légales
- Suivi des erreurs et sauvegardes

## 6. Modèle économique

Décidé le 30 décembre 2026. Le contenu gratuit a changé le 31 décembre ; ce choix est provisoire et sera revu avant la vente.

- **Premium :** 5 € par mois ou 30 € par an. Une seule personne paie pour toute la famille.
- **Essai :** 7 jours gratuits, sans carte bancaire.
- **Sans abonnement :** les horaires, le contenu du jour et les cartes. Après l'essai, les objectifs restent visibles et peuvent être effacés, mais plus modifiés.
- **Toujours gratuits :** le Coran et les hadiths.

**Premium au lancement :** objectifs personnels et communs, planning de l'iftar. Le bilan du mois est prévu avant l'Aïd. Les plans personnalisés viendront plus tard et ne seront pas présentés comme disponibles.

## 7. Hors périmètre de la V1

- Lecture du Coran dans l'application : la V1 suit seulement l'avancée (décidé)
- Duo de motivation : le groupe familial gratuit couvre déjà ce besoin (décidé)
- Mode pause complet et suivi des jours à rattraper (décidé)
- Espace enfants, histoires et étoiles
- Mur de douas
- Audios et plans personnalisés
- Publication sur l'App Store et Google Play : après le lancement web [À confirmer]
- Mois offert pour une invitation
- Bilan du mois : prévu pendant le Ramadan, avant l'Aïd
- Classement public, publicité, revente de données : exclus définitivement

## 8. Règles non négociables

- **Fiabilité :** aucun contenu religieux publié sans source ni validation.
- **Droits :** aucune traduction utilisée sans licence vérifiée.
- **Vie privée :** la religion est une donnée sensible selon le RGPD. Consentement clair, collecte minimale.
- **Sincérité :** aucun classement, aucune pression religieuse pour vendre.

## 9. Mesure du succès

**Objectif au 9 mars 2027 :** environ 20 familles actives, c'est-à-dire avec au moins 2 membres qui utilisent l'application chaque semaine. [À confirmer : 20 familles actives, et non 20 abonnés]

| Indicateur | Pourquoi |
|---|---|
| Familles avec au moins 2 membres actifs | Vérifie que l'idée centrale fonctionne |
| Familles encore actives après 7 jours | Vérifie l'utilité réelle |
| Essais devenus payants | Vérifie que l'offre vaut son prix |
| Abonnés actifs un mois après l'Aïd | Vérifie l'intérêt hors Ramadan |

## 10. Moyens et contraintes

- **Équipe :** deux personnes.
- **Coûts :** offres gratuites en priorité, plus un nom de domaine et les frais de publication sur les stores.
- **Relecture religieuse :** indispensable avant toute publication de contenu.
- **Code :** dépôt GitHub public. Aucun secret, aucune donnée personnelle et aucun contenu sous licence non vérifiée ne doit y être envoyé.

## 11. Risques

| Risque | Réponse prévue |
|---|---|
| Délai de 37 jours avant l'ouverture | Réduire le périmètre, ne pas déplacer la date |
| Relecteur religieux introuvable | Contacter 5 personnes tout de suite ; sans validation, F2 ne sort pas |
| Encaissement impossible à temps | Lancer en gratuit, activer le Premium ensuite |
| Validation des stores trop longue avant le 8 février | Sortir d'abord sur le web, publier sur les stores ensuite |
| Limites des offres gratuites dépassées | Choisir des outils avec alerte de quota ; suffisant pour l'objectif de 20 familles, à vérifier en phase 2 |
| Code et idée visibles par tous | Accepté : dépôt public. Scan des secrets obligatoire dans la CI |
| Rappels peu fiables sur iPhone | Tester en premier, export calendrier en secours |
| Le gratuit suffit aux familles | Mesurer l'usage de l'iftar et des objectifs, puis ajuster |
| Désabonnements après l'Aïd | Offre annuelle, bilan du mois, programme Chawwal |
