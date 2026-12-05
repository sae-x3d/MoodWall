1. Installer les dépendances et préparer Android
cd /app
npm ci
npm run android:prepare
chmod +x android/gradlew

2. Afficher les empreintes de signature
cd android
./gradlew signingReport

Dans le résultat, repère Variant: debug et copie son SHA1.


3. Configurer Firebase
Dans la console Firebase du même projet :
- Authentication → Sign-in method → Google : active Google, renseigne l’adresse d’assistance et enregistre.
- Paramètres du projet → Tes applications → Android com.moodwall : ajoute le SHA-1 debug.
- Télécharge ensuite le nouveau google-services.json. Ces étapes sont nécessaires pour configurer la connexion Google. Documentation Firebase


4. Remplacer la configuration et reconstruire l’APK
cd app/
npm run android:prepare
./gradlew assembleDebug

Recherche de publications (interface Instant)
- La page /recherche affiche uniquement l’historique au premier accès. Les quinze dernières recherches sont conservées sur l’appareil, séparément pour chaque compte (Preferences Android, localStorage sur le Web).
- La saisie ne lance aucune requête. Le bouton Rechercher ou la touche de validation lance une recherche paginée de 20 documents candidats maximum. Les résultats affichés correspondent à tous les mots saisis. Les accents sont ignorés ; les débuts de mots de 2 à 12 caractères, les mots complets, les auteurs et les #hashtags sont pris en compte.
- Les liens de hashtags préremplissent la page sans lancer automatiquement la recherche.
- Publier le contenu de firestore/firestore.rules dans la console Firebase avant d’utiliser cette version : les publications contiennent maintenant searchTokens.
- Dans Firestore > Index > Index composites, créer un index de portée Collection sur posts : searchTokens (Tableaux / Contient), puis created_at (Décroissant). Attendre son état Activé. Sa définition est aussi dans firestore/firestore.indexes.json.
- Les nouvelles publications et modifications enregistrent leurs mots-clés. Les anciennes publications sont indexées automatiquement lorsque leur auteur revient dans l’application après la publication des règles, sans changer leur date. Elles deviennent alors recherchables.
- Plusieurs mots peuvent produire une page vide ou courte : Firebase filtre le premier mot, puis l’application conserve les récits contenant aussi les autres mots. Le bouton de pagination permet de continuer. La saisie ne télécharge jamais tout le fil.
- Vérifications : dans app, npm run test:search et npm run test:loading ; à la racine, npm run test:rules.


Notifications regroupées et discussions
- Publier le fichier complet firestore/firestore.rules dans la console du projet de cette application avant d’utiliser cette version. Les règles ajoutent les réponses de commentaires, les likes de commentaires et les champs d’identification des publications. Aucun déploiement distant n’est effectué par la préparation Android.
- Une notification par publication pour les réactions, une autre pour les commentaires. Le nombre indique les personnes distinctes ; le lien ouvre le commentaire le plus récent. Les mentions dans les commentaires et les identifications dans les publications restent séparées. Les réponses sont regroupées par commentaire parent, avec accès à la dernière réponse. Les likes de commentaires sont regroupés par commentaire.
- Une nouvelle interaction fait remonter le groupe et le rend non lu. Une notification masquée peut réapparaître lorsqu’elle reçoit une nouvelle interaction. Les lectures et suppressions restent locales, séparées par compte, avec migration des anciens états.
- Les commentaires utilisent parent_id : les réponses de chaque branche sont affichées sous leur parent avant la branche suivante. La profondeur logique est libre ; le retrait visuel est limité sur mobile avec une indication du niveau. Supprimer un commentaire remplace son texte et conserve ses réponses.
- La collection commentReactions stocke un like par personne et par commentaire. Les requêtes sont limitées à la publication ouverte ou aux likes reçus sur ses commentaires.
- Les publications enregistrent taggedUserIds et taggedAt afin de retrouver les identifications même sur les anciennes publications. Les anciennes identifications sont indexées lors du retour de leur auteur, en conservant leur date initiale.
- Les notifications sont calculées à partir des interactions existantes : regrouper 1000 commentaires dans une ligne ne transforme pas ces 1000 documents Firestore en un seul document.
- Vérifications : dans app, npm run test:activity, npm run test:loading, npm run test:search ; à la racine, npm run test:rules.


Mentions dans le texte et mention globale
- Le formulaire de publication propose les mentions avec @ directement dans le message. Le champ « Avec qui ? » est retiré. Les anciennes identifications sont reprises dans le texte à l’édition ; les suggestions utilisent les membres déjà connus de l’application, sans requête par frappe.
- Chaque commentaire racine et tous ses descendants partagent une carte. L’action Répondre est dans le menu à trois points ; les likes restent directement accessibles.
- @tout le monde est proposé dans les publications, les commentaires et leur édition. Il notifie les membres déjà inscrits, sauf l’auteur, sans enregistrer une liste de tous les destinataires.
- Une utilisation par compte et par journée civile (minuit à Madagascar, UTC+3), publications et commentaires confondus. La transaction Firestore et les règles contrôlent le quota dans broadcastLimits/{uid}. Deux appareils ou deux envois simultanés partagent cette même limite.
- Si le quota quotidien est déjà utilisé, l’envoi reste autorisé : @tout le monde reste du texte simple, sans surbrillance ni notification globale. Les mentions individuelles restent actives. Éditer ensuite ce texte simple ne réactive pas la mention globale.
- Garder @tout le monde dans un contenu déjà publié lors d’une édition ne crée pas un nouveau ping et conserve everyoneAt. Le retirer puis le réajouter exige un nouveau quota ; supprimer le contenu ne rembourse pas l’utilisation. Les envois globaux nécessitent une connexion pour valider la transaction.
- Remplacer à nouveau le fichier complet firestore/firestore.rules dans la console Firebase pour autoriser mentionEveryone, everyoneAt et le compteur quotidien. La collection de quota est créée automatiquement lors du premier envoi global. Aucun nouvel index composite n’est nécessaire pour ces nouvelles requêtes.


Affichage des commentaires par cinq
- La discussion affiche d’abord cinq commentaires parents, avec la première réponse de chaque parent visible. Les boutons PLUS / Réduire, côte à côte, affichent ou masquent cinq réponses à la fois en conservant la première. Les commentaires parents ont les mêmes commandes compactes.
- La pagination est locale, sur les données déjà présentes : aucun bouton d’affichage ne crée de requête Firestore. Cela réduit le nombre d’éléments rendus, sans modifier les lectures initiales du listener de commentaires existant.
- Actualiser la discussion remet les limites à cinq parents et rétablit une seule réponse visible par parent, même si la page avait été ouverte par une notification.
- Une notification révèle automatiquement les parents et la page contenant le commentaire ciblé. Envoyer un commentaire ou une réponse révèle aussi le nouveau message, sans requête supplémentaire pour son affichage.

Couvertures et publications masquées
- Écrire affiche une zone d’import 4:3. Le recadrage propose déplacement, zoom et recentrage avant validation ; annuler conserve la couverture existante. Le JPEG final reste limité à 120 000 caractères comme auparavant, sans nouveau champ Firebase.
- Masquer dans le fil conserve seulement un titre et une miniature locale (30 000 caractères maximum) par publication et par compte. Paramètres affiche deux cartes par ligne ; toucher une carte la réaffiche. Ces choix ne sont pas synchronisés entre appareils et restent distincts des favoris. Aucune requête Firestore n’est ajoutée pour masquer, afficher la grille ou restaurer.
- Les liens En réponse à remontent au parent, le révèlent si nécessaire et le surlignent sans requête.
- Une perte de réseau conserve les publications déjà chargées, affiche une indication Hors ligne et empêche les requêtes de pagination/actualisation inutiles. Les pages déjà présentes dans le cache Firestore restent consultables ; cela ne garantit pas l’accès aux publications jamais chargées ni le démarrage hors ligne du site Web sans service worker.

Menu des paramètres
- L’engrenage du profil ouvre un menu : Modifier le profil, Modifier le mot de passe, Apparence, Publications masquées et Se déconnecter. Chaque rubrique a sa propre route protégée sous /parametres ; le retour ramène au menu. Seule la page Modifier le profil charge le formulaire du profil.
- Masquer et réafficher une publication demandent confirmation, depuis le menu de publication comme depuis la grille des publications masquées. Annuler conserve l’état précédent ; une confirmation ouverte sur un compte ne s’applique pas au compte suivant.
