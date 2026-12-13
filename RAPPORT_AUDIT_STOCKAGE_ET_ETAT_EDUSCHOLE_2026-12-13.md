# EduSchole — état du SaaS et audit du stockage

**Date : 13 décembre 2026**

**Projet :** `/home/ubuntu/eduflow`, branche `main`

**Périmètre de ce rapport :** améliorations locales de l’accueil et des parcours d’accès, état du code et diagnostic du stockage. L’implémentation du stockage reste en attente de validation.

L’accueil et les parcours d’inscription/connexion ont été clarifiés localement. Le diagnostic recommande de conserver Supabase comme registre des métadonnées et des permissions, R2 privé pour les vidéos volumineuses et Supabase Storage privé pour les petits documents. Aucun code de stockage, migration, donnée distante, déploiement ou dépôt GitHub n’a été modifié.

## Modifications locales effectuées

`src/features/public/HomePage.tsx` distingue les fondations existantes des services qui nécessitent encore une configuration ou un développement. La connexion dispose d’un lien direct. Le parcours enseignant mène à `/register?intent=teacher`; les mentions de tarifs précisent qu’il s’agit de propositions non activées. Les boutons de paiement indisponibles ne simulent pas une offre active.

`src/features/auth/AuthPages.tsx` conserve l’inscription publique limitée aux comptes élève et parent. Le paramètre `intent=teacher` ne crée pas de rôle enseignant : après inscription et retour de vérification d’adresse, l’utilisateur est dirigé vers `/access-request`. Les titulaires d’un compte existant peuvent ouvrir cette demande après connexion. Les illustrations décoratives sont signalées comme non pertinentes aux lecteurs d’écran.

`src/styles.css` ajoute des transitions d’entrée discrètes sur l’accueil et les formulaires, sans animer `transform` des éléments interactifs. La règle existante `prefers-reduced-motion: reduce` limite les animations et les transitions. Les styles d’authentification et les sections de l’accueil restent responsive.

## Vérifications d’interface et limites d’authentification

- `pnpm lint` : réussi.
- `pnpm typecheck` : réussi.
- `pnpm test` : 79 tests réussis dans 11 fichiers.
- `pnpm build` : réussi. Vite signale un chunk JavaScript minifié de 547,14 kB, au-dessus du seuil d’avertissement de 500 kB; le build n’échoue pas.
- Serveur local Vite sur le port configuré 3000 : démarré et joignable.
- HTTP : `/`, `/register?intent=teacher`, `/login` et `/manus-routes.json` renvoient 200. Le manifeste JSON contient 55 routes et déclare `/register`, `/login`, `/auth/callback` et `/access-request`.
- Contrôle statique des liens : 31 destinations littérales dans l’accueil, l’authentification et le menu/pied de page correspondent à une route du manifeste.
- Captures vérifiées : accueil, inscription enseignante et connexion à 1280×900, 768×1024 et 390×844. Les vues capturées ne montrent pas de débordement manifeste.

Les variables Supabase ne sont pas présentes dans l’environnement local. L’interface l’indique; les formulaires ne joignent aucun service. L’inscription, le courriel de vérification, la connexion, les redirections Auth, le garde d’accès, les autorisations RLS et les parcours Google ne sont donc pas validés en conditions réelles. Le clic navigateur n’a pas soumis de formulaire. La route `/access-request` représente le formulaire de demande existant; le dossier complet enseignant décrit plus loin dans le backlog (diplômes, expérience, justificatifs, décisions) reste à terminer.

L’état Git avant l’ajout de ce rapport montrait seulement les trois fichiers UI/Auth ci-dessus modifiés. Aucun commit ni push n’a été fait. Aucun fichier de stockage n’a été modifié.

## Diagnostic du stockage actuel

L’application utilise déjà deux stockages physiques avec un registre logique partagé par PostgreSQL, mais pas encore un stockage physique unique. Les nouvelles vidéos passent par Cloudflare R2; les PDF et ressources plus légères restent dans des buckets privés Supabase Storage. Ce partage est compatible avec l’objectif du cahier des charges si les métadonnées et autorisations restent centralisées dans Supabase.

Le dépôt comprend un upload multipart direct du navigateur vers R2. Les parties font 8 MiB et trois sont envoyées en parallèle. L’API utilise des URLs présignées; la taille maximale déclarée est 2 GiB. L’interface enseignant affiche la progression et permet d’annuler. La lecture vidéo utilise une URL temporaire et le lecteur HTML5. Les PDF et ressources Supabase sont privés et l’interface génère des liens signés courts.

L’API R2 contrôle le bearer Supabase, le rôle enseignant actif, la propriété du brouillon et les droits de revue ou de lecture. Les accès vidéo sont soumis aux statuts et rôles explicitement gérés par le code; le parent n’est pas inclus dans le contrôle explicite de lecture décrit par l’API. Les parcours mobile, les codecs, les permissions Storage distantes et les réponses réelles R2 ne sont pas testés ici.

Les lacunes identifiées dans le code sont les suivantes :

- Après rechargement, l’état multipart et ses ETags ne sont pas persistés côté client. La reprise d’un transfert interrompu n’est donc pas une fonction livrée.
- Le dépôt ne montre pas de réconciliation automatique des objets orphelins ni de cycle de vie R2 configuré. Les sessions ont une expiration enregistrée, mais la purge effective doit être mise en place et vérifiée.
- L’API peut supprimer un brouillon, mais l’espace enseignant n’offre pas de gestion complète de tous les fichiers (remplacement, suppression et organisation).
- Le lecteur et la progression enregistrée permettent une reprise en ligne par compte; la synchronisation mobile/ordinateur n’a pas été testée contre Supabase.
- Il n’existe ni service worker, ni base locale IndexedDB, ni gestion applicative des téléchargements hors ligne dans le dépôt inspecté. Ouvrir un lien PDF signé ne constitue pas une bibliothèque hors connexion.
- Le tableau d’administration n’affiche pas de métriques R2 agrégées par type, volume, activité ou erreur.
- Aucun pipeline de transcodage, de génération de miniatures, de HLS ou de validation complète des codecs n’a été établi. Le code accepte le parcours MP4 prévu; il ne faut pas annoncer les autres fonctions comme disponibles.

Ces constats sont une inspection du code et des migrations locales, pas un test du compte Cloudflare ou de la base de production. La migration `supabase/migrations/20261206160000_r2_learning_video_storage.sql` est additive et versionnée, mais n’a pas été appliquée.

## Architecture recommandée, sans migration automatique

1. Conserver Supabase Auth, PostgreSQL, RLS et les métadonnées comme source de vérité. Toute ressource doit avoir un statut, un propriétaire, un type, une taille et des relations au curriculum. L’application vérifie les droits avant d’émettre une URL temporaire.
2. Garder R2 privé pour les vidéos volumineuses et Supabase Storage privé pour les PDF, images et documents légers. « Stockage unifié » signifie une interface et un registre logique communs, pas nécessairement un seul fournisseur physique.
3. Continuer à envoyer les vidéos directement du navigateur vers R2. Ne pas faire transiter les corps vidéo par une Vercel Function : sa limite standard est de 4,5 MB. Les clés R2 et la clé `service_role` restent exclusivement serveur.
4. Rendre la reprise multipart idempotente : conserver côté serveur l’état d’upload et les parties terminées, renouveler les signatures à la reprise, vérifier le fichier sélectionné, et permettre la réannulation. Sur mobile, après fermeture de page, prévoir une nouvelle sélection du fichier si le navigateur ne conserve pas son accès.
5. Ajouter une tâche de réconciliation avec mode simulation, journaux et validation avant suppression : comparer les objets et métadonnées, identifier les multipart abandonnés, puis supprimer seulement après délai et contrôle d’intégrité. Ne pas effacer les originaux existants ni migrer automatiquement les ressources.
6. Pour le hors-ligne, commencer par les PDF explicitement téléchargeables et autorisés, avec stockage local contrôlé, état visible, révocation/expiration et synchronisation de progression quand le réseau revient. Ne pas mettre en cache des brouillons ou données d’un autre compte. Reporter la vidéo hors ligne et HLS à une étape distincte avec analyse de sécurité et coûts.
7. Alimenter les statistiques d’administration depuis des agrégats vérifiés, sans exposer de jeton Cloudflare au navigateur. Mesurer l’usage, les échecs, les objets orphelins et les catégories.
8. Tester Android, iPhone, tablette et ordinateur avec des comptes de test par rôle et une base isolée : envoi, reprise, annulation, lecture Range, accès autorisé/refusé, téléchargement, révocation, reconnexion et absence d’accès hors connexion aux ressources non autorisées.

Les URLs présignées sont des jetons porteurs : toute personne qui les obtient peut accéder temporairement à l’objet selon l’opération signée. Les journaux et outils d’analyse ne doivent pas les enregistrer. Les politiques CORS R2 doivent être limitées aux origines et méthodes nécessaires.

## Coûts de stockage estimatifs

Estimations Cloudflare R2 Standard au 13 décembre 2026. Elles supposent que le volume indiqué est utilisé continûment, et excluent taxes, coûts d’hébergement, traitement vidéo, sauvegarde et dépassement des quotas d’opérations.

| Volume moyen | À 0,015 USD/GB-mois | À 0,0185 USD/GB-mois |
| --- | ---: | ---: |
| 50 GB | 0,60 USD/mois | 0,74 USD/mois |
| 100 GB | 1,35 USD/mois | 1,67 USD/mois |

Le calcul retire les 10 GB-mois inclus. Cloudflare annonce le tarif 0,0185 USD pour les nouvelles souscriptions pay-as-you-go à compter du 1er janvier 2027; les souscriptions antérieures passent au tarif le 15 mars 2027. R2 inclut mensuellement un million d’opérations Class A et dix millions Class B; les dépassements sont facturés 4,50 USD et 0,36 USD par million. L’egress Internet R2 est gratuit.[1]

Supabase Pro commence à 25 USD/mois avec 100 GB de stockage fichier inclus, puis 0,0213 USD/GB au-delà, selon la tarification consultée.[2] Le coût de production total dépendra du plan Supabase choisi et de l’hébergement Vercel. Une Function Vercel ne doit pas servir de proxy vidéo au-delà de la limite standard de corps de 4,5 MB.[3]

## Travaux restant pour terminer le SaaS

Le backlog local distingue le code écrit des services configurés. Les phases 1 à 4 disposent d’interfaces, de migrations et de logique locales, mais leurs cases d’intégration restent ouvertes tant que les parcours Supabase/RLS ne sont pas exécutés dans un environnement de test. La Phase 4 a une migration additive non appliquée; EduAI n’est pas déployé ni configuré avec une clé fournisseur.

Les priorités sont :

1. Configurer un projet Supabase de test, les URL et clés publiques nécessaires côté frontend et les secrets serveur dans Vercel. Appliquer les migrations d’abord sur une base isolée, vérifier leur ordre et tester rôles, RLS, Storage, RPC, Auth et parcours de confirmation.
2. Terminer l’harmonisation des comptes parent et enseignant déjà identifiée dans `TODO.md`. Le parcours enseignant exige encore un dossier professionnel plus complet, les justificatifs privés, les étapes de décision et la validation admin qui active le rôle. Le lien UI ajouté ici ne remplace pas ces fonctions.
3. Finaliser et tester le stockage décrit ci-dessus après votre approbation : reprise, nettoyage, gestion de fichiers, hors-ligne autorisé, mesures admin et tests sur appareils physiques.
4. Tester les évaluations et examens Phase 4 en environnement isolé. Configurer puis déployer EduAI seulement après fourniture des secrets et des origines autorisées, avec tests de quota et d’accès.
5. Vérifier l’ensemble des espaces par rôle, y compris les refus inter-comptes, les données de mineurs et le parcours d’un administrateur initial. Le bootstrap du premier admin reste une opération contrôlée par le propriétaire.
6. Valider tarifs, paiements, abonnements, notifications planifiées, politiques de confidentialité et obligations locales avant tout lancement commercial. Les prix vus sur l’accueil ne sont pas des offres actives.
7. Réduire le chunk JavaScript au-dessus du seuil Vite, puis refaire le contrôle complet responsive et les essais de bout en bout avant publication.

Les migrations Supabase ne doivent pas être appliquées en production sans autorisation. Le code présent dans `main` n’a pas été poussé pour cette tâche; toute publication et tout push attendent une demande explicite.

## Sources officielles

[1]: https://developers.cloudflare.com/r2/pricing/ "Cloudflare R2 pricing"
[2]: https://supabase.com/pricing "Supabase pricing"
[3]: https://vercel.com/docs/functions/limitations "Vercel Functions limitations"
[4]: https://developers.cloudflare.com/r2/objects/upload-objects/ "Cloudflare R2 upload objects"
[5]: https://supabase.com/docs/guides/storage/uploads/resumable-uploads "Supabase resumable uploads"
