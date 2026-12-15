# eduschole — Suivi des phases 1 à 4

Les critères et statuts des Phases 1–3 ci-dessous sont conservés comme historique. La Phase 4 a été explicitement autorisée le 4 décembre 2026, en local uniquement. Les cases restent non cochées tant que la vérification live Supabase n’a pas été faite; chaque étape distingue le code livré des services réellement configurés.

## Phase 1 — Fondations (historique conservé)

### Identité visuelle et site public — livré

- [x] « Mets en place l'identité visuelle eduschole et une interface professionnelle, moderne et responsive, avec priorité aux smartphones. » Utiliser le logo fourni, les couleurs et principes du cahier des charges; veiller à la cohérence mobile, tablette et ordinateur. **Vérifié visuellement aux formats smartphone, tablette et ordinateur.**
- [x] « Développe la page d'accueil publique complète. » Inclure les sections d’accueil prévues au cahier (présentation, fonctionnalités de la plateforme, EduAI présenté comme vision sans prétendre qu’il est actif, cours, niveaux scolaires, espace parents, enseignants, avantages, tarifs proposés configurables à l’avenir, FAQ, appel à inscription et pied de page), avec navigation et routes publiques utiles; signaler clairement toute fonctionnalité non disponible en Phase 1. **Les blocs tarifs indicatifs et FAQ ont été ajoutés à l’accueil; les prix et services non actifs sont explicitement signalés.**
- [x] « L'expérience doit être simple, fluide, professionnelle et adaptée à une plateforme éducative internationale. » L’identité ne contient ni drapeau, ni carte nationale, ni nom de pays comme identité de marque.

### Authentification, profil et rôles — code livré; test live en attente de Supabase

- [ ] « Implémente l'authentification Supabase : Inscription. Connexion. Déconnexion. Connexion Google si la configuration le permet. Mot de passe oublié et réinitialisation. Vérification de l'adresse email. » Tester les parcours réellement configurables; ne pas afficher Google comme opérationnel sans configuration fournisseur, URL de retour et test. **Le client et les parcours sont écrits; les variables Supabase étant absentes, aucune authentification réelle ni aucun test de bout en bout n’a été exécuté. Google reste masqué par défaut et nécessite configuration/test avant activation.**
- [ ] « Mets en place les profils utilisateurs et une attribution sécurisée des rôles. Aucun utilisateur ne doit pouvoir devenir administrateur depuis l'inscription publique. » Ne pas permettre l’auto-attribution d’un rôle privilégié; les autorisations sont contrôlées côté serveur/base et dans les policies, pas seulement par l’interface. Éviter toute exposition de secret au frontend. **Le trigger et les grants/RLS sont livrés dans la migration et ont été audités statiquement; le test sur instance Supabase attend l’application de la migration.**

### Onboarding et tableau de bord étudiant — code livré; test live en attente de Supabase

- [ ] « Développe l'onboarding étudiant avec le niveau, la classe, la série si applicable et les informations nécessaires. » Utiliser une taxonomie configurable; les séries ne s’appliquent qu’aux classes concernées. Ne présenter aucun programme comme officiel sans validation par une source officielle. **Le formulaire et le référentiel sont implémentés; vérification avec un compte étudiant réel bloquée tant que Supabase n’est pas relié.**
- [ ] « Crée le premier tableau de bord étudiant avec une interface fonctionnelle et des états vides honnêtes. » Les contenus, activités, résultats ou statistiques inexistants restent explicitement vides et ne sont pas simulés. **Le dashboard est implémenté et ses états vides sont visuellement vérifiés; les requêtes réelles et la garde de session nécessitent Supabase.**

### Supabase, migrations et RLS — migration versionnée livrée, non appliquée

- [ ] « Configure Supabase proprement : migrations versionnées, contraintes, permissions et politiques RLS adaptées. » Activer RLS sur les tables contenant des données privées; permettre à un étudiant l’accès à ses propres données seulement; préparer des rôles parent/enseignant/admin sans leurs fonctionnalités Phase 2; les rôles privilégiés sont attribués par procédure sécurisée. **La migration additive et ses policies sont livrées, puis vérifiées statiquement; aucune base Supabase n’était connectée et la migration n’a pas été exécutée.**
- [x] Ne supprimer aucune donnée existante; ne jamais désactiver RLS pour contourner une erreur; ne placer aucun secret dans le frontend. Ne pas inscrire de valeur secrète dans le dépôt. **Aucune donnée externe n’a été modifiée; le contrôle des sources n’a trouvé aucune clé service/provider.**

### Préparation de l’architecture pour la suite — livré

- [x] « Prépare l'architecture pour les futurs espaces parent, enseignant et administration sans développer leurs fonctionnalités maintenant. » Prévoir séparation de modules, typage et conventions extensibles. Ne pas passer à la Phase 2.
- [x] Ne développer que la Phase 1. Ne pas développer les fonctionnalités des phases ultérieures telles que liaison parent-enfant, soumissions enseignant, gestion admin, contenus pédagogiques complets, exercices, examens, assistant IA, abonnements/paiements, notification métier, PWA ou applications natives. **Aucun de ces modules n’est livré comme opérationnel.**

### Qualité et rapport Phase 1 — rapport livré; tests externes bloqués

- [ ] « Vérifie le fonctionnement réel des formulaires, boutons, routes et permissions. » « Effectue les tests nécessaires : build, TypeScript, lint, authentification, navigation, responsive et sécurité des permissions. » Rapporter distinctement les tests réussis, échoués, bloqués par une configuration externe et non exécutés; ne pas prétendre à des tests Auth contre Supabase sans service configuré. **Build, TypeScript, lint, tests locaux, routes/manifeste, captures responsives et quelques interactions front sont vérifiés. Auth, RLS et les permissions runtime ne sont pas testables avant configuration Supabase.**
- [x] « Ne crée pas de fausses fonctionnalités ou de fausses statistiques. » « Ne prétends pas qu'une intégration est opérationnelle si elle n'a pas été testée. »
- [x] À la fin, fournir un rapport précis indiquant « Ce qui a été développé; Les fichiers créés ou modifiés; Les migrations exécutées; Les tables et politiques RLS; Les fonctionnalités réellement opérationnelles; Les tests réussis et échoués; Les variables d'environnement nécessaires; Les éventuelles configurations que je dois effectuer manuellement sur Supabase ou Vercel. » Distinguer les migrations livrées des migrations réellement appliquées.
- [x] Préserver le projet et arrêter à la fin de Phase 1 pour attendre la validation de l’utilisateur. Ne pas déployer publiquement sans demande distincte. **Phase 1 a été remise et validée; la validation de Phase 2 ne vaut pas autorisation de Phase 3.**

## Phase 2 — Espaces utilisateurs (code livré; intégration Supabase live en attente)

### Espace parent — demandes complètes à livrer

- [ ] « Créer : Tableau de bord parent. Ajout et association sécurisée d'un ou plusieurs enfants. Demande de liaison avec confirmation. Liste des enfants associés. Consultation de leur progression. Résultats des exercices et examens eduschole. Chapitres terminés et difficultés. Objectifs d'apprentissage. Notifications et rapports hebdomadaires ou mensuels. » **Avancement :** interfaces parent, demande/code/acceptation/révocation, progression/rapports à la demande, objectifs et notifications sont codés; exécution RPC, RLS et lectures live non testées faute de Supabase configuré.
- [ ] « Le parent ne doit accéder qu'aux enfants dont le lien a été validé. » L’autorisation doit aussi être contrôlée par la base/RLS. Choix approuvé : code d’invitation à usage unique généré par l’élève, demande déposée par le parent, approbation/refus de l’élève avant activation; le lien ne sera pas présenté comme une vérification juridique de tutelle. Une demande en attente ne dévoile pas les données de l’élève. **Avancement :** séparation participants/liaisons actives est implémentée dans les RPC/RLS et couverte statiquement; l’isolement entre comptes n’a pas été testé en base réelle.
- [ ] Progrès, résultats, chapitres et difficultés doivent provenir de données réelles. Comme les fonctions pédagogiques concernées ne sont pas encore livrées, afficher des états vides honnêtes; permettre la consultation de rapports semaine/mois à la demande et des notifications in-app, sans prétendre envoyer des rapports planifiés par email/push. **Avancement :** aucun jeu de données simulé; comptes exacts et limite de lignes visible sont en place; génération effective attend les données pédagogiques des phases ultérieures.

### Espace enseignant — dépôts et validation admin

- [ ] « Créer : Profil enseignant. Présentation et matières enseignées. Gestion des cours et ressources. Dépôt de PDF, vidéos et exercices. Liste des contenus soumis. Statut : brouillon, soumis, en examen, approuvé ou refusé. Statistiques de contribution. » Les dépôts PDF/vidéo sont dans un stockage privé, visibles uniquement selon les permissions. **Avancement :** profil, cours proposés, ressources, contributions, uploads privés, états et statistiques réels sont codés; uploads et permissions Storage live non testés.
- [ ] « Les enseignants contributeurs ne paient pas pour publier leurs contributions. Aucun contenu ne doit être publié comme contenu validé sans approbation administrative. » Seul un administrateur peut approuver; tracer les décisions. Les dépôts d’exercices sont des soumissions éditoriales, pas un moteur d’exercices destiné aux élèves; approbation ne signifie pas que les fonctionnalités pédagogiques Phase 3/4 sont livrées. **Avancement :** aucun parcours de paiement ajouté; seuls les RPC administrateurs autorisent revue/approbation et chaque contribution conserve ses retours; validation live non testée.
- [ ] Aucun indicateur de contribution ou de publication fictif; les statistiques sont calculées à partir des données réelles de ce compte. **Avancement :** agrégats calculés depuis les soumissions du compte; les compteurs runtime restent à vérifier avec des comptes réels.

### Espace administrateur — contrôle et audit

- [ ] « Créer : Tableau de bord général. Gestion des utilisateurs. Gestion des étudiants, parents et enseignants. Gestion des rôles et permissions. Validation des enseignants et des contributions. Gestion des notifications. Journal des actions administratives. » Les compteurs viennent de la base, sans métriques fictives. **Avancement :** dashboard, listes paginées, rôles, demandes de validation, notifications et audit sont codés avec lectures/écritures RPC; aucune action admin live n’a été testée.
- [ ] Le tableau admin affiche des routes protégées côté interface et des mutations autorisées uniquement via des politiques RLS/RPC ou fonctions serveur qui vérifient le rôle appelant. Le journal d’actions est append-only et réservé aux personnes autorisées. **Avancement :** guards d’interface et protections RLS/RPC + journal en écriture serveur sont présents; tests d’accès permis/refusés à effectuer après migration.
- [ ] Le premier compte admin est bootstrapé par le propriétaire depuis un canal Supabase administrateur/SQL de confiance; aucune inscription publique ni aucun enseignant ne peut s’accorder le rôle admin. **Avancement :** aucun bootstrap/droit admin public; l’attribution initiale reste une action propriétaire manuelle Supabase après vérification de l’UUID.

### Sécurité Phase 2

- [ ] « Appliquer les permissions côté serveur. » Les guards frontend ne sont pas une frontière de sécurité; les contrôles sont dans Supabase/PostgreSQL/RLS et les RPC privilégiées. **Avancement :** contrôles RPC/RLS fournis dans la migration; aucune exécution Supabase live.
- [ ] « Renforcer les politiques RLS. » Activer RLS sur toute nouvelle table privée et sur les objets du bucket de contributions; tester accès légitimes et refusés. **Avancement :** 13 nouvelles tables activent RLS, avec tests statiques; RLS sur la base cible et Storage non éprouvés.
- [ ] « Protéger les données des mineurs. » Minimiser données exposées, protéger les progressions et résultats, ne pas prétendre que la liaison est une vérification légale de tutelle; aucune messagerie publique ajoutée. **Avancement :** minimisation par liaison active, code à usage unique, affichage parcimonieux et limite de tutelle mentionnée; révision légale séparée requise.
- [ ] « Empêcher l'accès aux données d'autres utilisateurs. » Un parent ne lit que ses enfants validés; un enseignant ne lit que son profil/contenu; chaque utilisateur ne lit que ses notifications; l’admin agit selon son rôle. **Avancement :** filtres propriétaire, rôle et liaison active codés; test inter-comptes reste bloqué.
- [ ] « Ne pas permettre à un enseignant de s'attribuer des droits administratifs. » Les rôles parent/enseignant exigent approbation; aucun chemin public d’attribution admin; rôles privilégiés protégés en base. **Avancement :** demandes publiques limitées à parent/enseignant et politiques/grants SQL interdisent l’auto-attribution admin; audit statique réussi, test live en attente.
- [ ] Ne supprimer aucune donnée Phase 1; migrations additives seulement; ne jamais désactiver RLS pour contourner un problème; aucune clé `service_role` ni autre secret côté frontend ou dans le dépôt. **Avancement :** nouvelle migration uniquement additive, aucune base modifiée, aucune RLS désactivée ni secret ajouté.

### Limite de périmètre et livraison

- [x] « Ne crée pas encore les fonctionnalités pédagogiques complètes de la phase 3. » Ne pas construire maintenant les cours/chapitres/leçons élèves, le lecteur, les exercices/examens actifs, corrections, EduAI, paiements, abonnements ou contenus pédagogiques complets. Les composants Phase 2 ne simulent pas ces fonctions. **Résultat :** aucune route, table, donnée ou moteur élève de Phase 3 n’a été ajouté.
- [ ] « Tester chaque espace avec les rôles concernés, les permissions, les accès interdits, les migrations et le responsive. » Rapporter ce qui est réellement testé; marquer les tests Auth/RLS/intégration comme bloqués si les paramètres Supabase, les migrations ou les comptes de rôle manquent. Ne jamais exécuter une migration contre une cible inconnue. **Avancement :** 12 tests locaux passent; TypeScript/lint/build/parse SQL/manifeste passent. Les tests Auth/RLS/Storage/accès interdits et affichage protégé responsive sont bloqués par l’absence de Supabase et comptes de test.
- [x] « À la fin, fournis un rapport détaillé et attends ma validation avant la phase 3. » Le rapport doit préciser les fichiers, migrations livrées/appliquées, tables/policies, comportements opérationnels, résultats de tests, limites et configurations Supabase/Vercel manuelles. Arrêter après Phase 2 et ne pas commencer Phase 3 sans validation. **Avancement à la clôture Phase 2 :** rapport créé dans `PHASE2_REPORT.md`; il distingue migrations livrées/non exécutées, fonctionnalités codées et contrôles bloqués. Phase 3 approuvée séparément le 16 novembre 2026; son périmètre est suivi ci-dessous, sans autoriser la Phase 4.

## Phase 3 — Système pédagogique (autorisée; intégration Supabase live en attente)

### Organisation scolaire configurable

- [ ] « Créer un système configurable : Pays et systèmes éducatifs. Niveaux. Classes. Séries lorsque nécessaire. Matières. Chapitres. » L’administrateur doit pouvoir configurer les programmes selon le système éducatif; ne pas coder en dur un nombre fixe de matières. Prévoir notamment : Primaire : CP1, CP2, CE1, CE2, CM1, CM2. Collège : 6e, 5e, 4e, 3e. Lycée : 2nde, 1re, Terminale. Séries configurables : A, C, D et autres. Conserver la taxonomie, les profils et les données des Phases 1–2; tout programme initial doit rester configurable et ne pas être présenté comme officiel sans validation. État Phase 3 : interface d’administration configurable, sans nombre fixe de matières; CP1–Terminale et séries sont saisissables comme référentiel, mais aucun programme n’est préchargé comme officiel. Tests UI/authentifiés réels en attente de Supabase.
- [ ] Reprendre les tables de systèmes/niveaux/classes/séries existantes sans les dupliquer; gérer plusieurs systèmes éducatifs par pays, l’appartenance classe-série et l’affectation matières/classes/chapitres selon la migration Phase 3 additive. Aucune suppression de donnée; référentiels modifiables réservés à l’administration. État Phase 3 : la migration réutilise systèmes/niveaux/classes/séries des phases précédentes, crée 11 tables supplémentaires, n’émet aucun DROP TABLE/TRUNCATE ni désactivation de RLS; audit statique local. Exécution DB non faite.

### Catalogue, leçons, favoris et reprise

- [ ] « Créer : Liste des cours. Recherche et filtres. Pages de matières et chapitres. Consultation des leçons. Favoris et historique. Reprise de lecture. » Le catalogue doit refléter le système, le niveau et la classe réels du compte, proposer des états vides honnêtes, et ne jamais inventer de cours ou de progression. État Phase 3 : catalogue, pages de cours, matière, chapitre, leçon, favoris, historique et reprise ajoutés; manifeste de 50 routes égal au routeur et 8 chemins testés HTTP 200. Lectures Supabase réelles non testées.
- [ ] « Chaque leçon doit pouvoir contenir : Titre et description. Objectifs pédagogiques. Introduction. Explications détaillées. Définitions. Exemples. Formules. Illustrations. Résumé. Points importants. Exercices associés. Documents et vidéos. Auteur et statut de validation. » Structurer et afficher ces champs sans inclure le moteur d’exercices/examens complet; les exercices associés éventuels restent des contenus éditoriaux sans tentative/correction élève Phase 3. État Phase 3 : champs éditoriaux structurés implémentés côté CMS, enseignant, types/migration et lecteur; exercices textuels seulement. Tests locaux de migration et de code réussis.
- [ ] Enregistrer les favoris, l’historique et la progression réelle de lecture/reprise par utilisateur, et appliquer l’accès au contenu publié approprié à sa classe. L’état parent Phase 2 ne doit recevoir que des événements de lecture réellement générés; aucun résultat d’exercice/examen ne doit être créé. État Phase 3 : RPC propriétaire pour favoris/progression, reprise par section pour leçon et position pour vidéo codées; absence de session Supabase réelle bloque le test de persistance et d’isolement.

### Bibliothèque et fichiers

- [ ] « Créer une bibliothèque de ressources avec : PDF. Documents. Images. Illustrations. Fiches de révision. Ressources téléchargeables selon les droits d'accès. Utiliser Supabase Storage pour les fichiers et PostgreSQL pour les métadonnées. » Stocker les fichiers durablement dans les buckets privés Supabase Storage et leurs métadonnées/liens dans PostgreSQL. Les droits de lecture/téléchargement doivent être vérifiés côté Storage/RLS; aucun lien public ne doit exposer un brouillon ou une ressource non publiée. État Phase 3 : bucket privé et métadonnées, dépôts PDF/DOCX/images/audio, contrôle MIME/taille/chemin, URL signée et accès selon publication codés. Upload/permissions Storage réels non testés.

### Espace vidéo

- [ ] « Créer un espace vidéo avec : Lecteur vidéo. Miniatures. Titres et descriptions. Durée. Classe, matière et chapitre. Historique et progression de visionnage. Prévoir l'utilisation de liens vidéo compatibles au départ. Ne pas prétendre héberger des vidéos si ce service n'est pas configuré. » Choix approuvé : lecteur initial pour liens externes YouTube/Vimeo; aucun hébergement ni upload de vidéos par eduschole n’est annoncé. Sauvegarder uniquement la progression que le lecteur externe permet réellement de mesurer. État Phase 3 : lecteur/miniatures/infos de vidéo YouTube et Vimeo, parseur, progression et reprises implémentés; 9 tests des liens vidéo passent. Fournisseurs et base réels à tester.

### Administration des contenus et contributions

- [ ] « L'administrateur doit pouvoir créer, modifier, organiser, valider, publier et archiver les contenus. » Couvrir la configuration du programme et la gestion des cours, leçons, ressources et vidéos; les mutations et transitions de statut sont contrôlées côté PostgreSQL/RPC et tracées, pas uniquement masquées dans l’interface. État Phase 3 : interface programme et CMS prend en charge création, édition de titre/description, approbation, publication et archivage; RPC/policies/audit vérifiés statiquement, aucune opération live.
- [ ] « Les enseignants peuvent soumettre leurs contenus, mais ne peuvent pas les publier directement comme contenus validés. » Réutiliser l’espace enseignant Phase 2 pour brouillons/soumissions et retours; seuls les administrateurs peuvent valider puis rendre un contenu accessible comme publié. Les contributions restent gratuites; aucune voie d’auto-publication enseignant. État Phase 3 : dépôts gratuits brouillon→soumission et états/retours intégrés à l’espace enseignant; la promotion canonique est réservée à une revue admin RPC. Test de permission backend live restant à faire.

### Sécurité, intégration et périmètre

- [ ] « Conserve toutes les fonctionnalités des phases précédentes. » Garder les routes, droits, parcours Auth et espaces parent/enseignant/admin des Phases 1–2; étendre leur code sans régression ni migration destructive. Toutes les nouvelles tables activeront RLS; aucune clé secrète/service-role dans le frontend. État Phase 3 : pages/espaces existants conservés et routeur étendu; pas de migration destructive détectée. Pas de test Supabase Auth/RLS live.
- [ ] « Ne développe pas encore les examens complets ni EduAI. » Aucun examen complet, moteur de correction, analyse IA, génération par IA, score fictif ou contenu pédagogique de démonstration ne doit être ajouté. Vérifié : aucun examen complet, moteur de correction, EduAI ou nouveau score n’a été ajouté; le champ « exercices » est une liste éditoriale.
- [ ] « Tester la création, modification, consultation, recherche, stockage, validation, permissions et affichage mobile. » Vérifier les parcours côté interface et permissions avec des contrôles locaux; distinguer tests réussis, échoués et bloqués. Les tests Auth/RLS/Storage/rôles live et l’application de migration ne peuvent être déclarés réussis sans Supabase configuré et une instance cible confirmée; ne pas exécuter de migration contre une cible inconnue. État vérifié localement : lint, TypeScript, 33 tests, build, 50 routes et screenshots 375×812; contrôle d’intégration Auth/RLS/Storage/création/revue/publication réel bloqué sans paramètres Supabase.
- [ ] « À la fin, fournir un rapport et attendre ma validation avant la phase 4. » **Historique à la clôture Phase 3 :** rapport dans `PHASE3_REPORT.md`; la Phase 3 avait été poussée sur `main`, sans déploiement Vercel. L’utilisateur a ensuite explicitement autorisé la Phase 4 le 4 décembre 2026, en local uniquement; aucun push ou déploiement n’en découle.


## Changement d’identité — eduschole

- [x] « Renomme entièrement le projet EduFlow en eduschole. Remplace l'ancien nom dans toute l'application, les pages, le tableau de bord, le menu, le favicon et les métadonnées. » Marque visible, libellés accessibles, titres de routes, package et métadonnées mis à jour; identifiants techniques Supabase/Storage conservés.
- [x] « Intègre les nouveau logo fourni et applique sa nouvelle identité visuelle : bleu nuit (#172554), bleu (#2563EB), orange (#F97316) et jaune (#FBBF24). » Logo horizontal versionné dans `public/eduschole-logo.png` pour rester portable vers Vercel; icône 256×256 utilisée comme favicon; CDN HTTPS de `logoUrl` vérifié, couleurs définies et slogan « Apprendre • Progresser • Réussir » appliqué.
- [x] « Conserve toutes les fonctionnalités, le code, les comptes utilisateurs et les données Supabase. Ne reconstruis pas le projet et ne supprime rien. » Changement limité à l’identité et aux métadonnées; aucun code métier remplacé, aucune migration/table/bucket modifié et aucune opération destructive Supabase exécutée.
- [x] « Vérifie que le site fonctionne toujours sur mobile et ordinateur, puis teste le build. » Captures Preview 1280×900 et 390×844; accueil, manifeste (50 routes) et icône HTTP 200; lint, TypeScript, 33 tests, build production et `git diff --check` réussis.


## Phase 4 — Évaluations, examens et EduAI (autorisée localement le 4 décembre 2026)

### Évaluations et examens

- [x] Le CMS admin crée des brouillons, structure les questions (choix unique, choix multiples, réponse courte), stocke les corrigés séparément, publie uniquement via RPC de validation, archive et corrige les réponses libres. Le contenu d’une évaluation publiée ou commencée est verrouillé côté base.
- [x] L’espace élève permet de reprendre ou démarrer une tentative, sauvegarde ses réponses sérialisées/débouncées, attend leur enregistrement avant soumission, gère le temps et montre les résultats/retours selon la configuration de visibilité.
- [x] La notation automatique et la correction manuelle s’exécutent en SQL; les événements de résultat sont envoyés aux rapports parentaux après notation complète. Des tests statiques Phase 4 couvrent RLS, privilèges, séparation des corrigés et validation JSON.
- [ ] Migration `20261204160500_phase4_assessments_eduai.sql` livrée dans le dépôt local, additive et non appliquée. Parse syntaxique PostgreSQL externe réussi (71 statements de premier niveau); les blocs PL/pgSQL ne sont pas compilés contre un serveur. Vérification des migrations préalables, test sur Supabase de test et tests réels de RLS/RPC obligatoires avant application.

### EduAI

- [x] Interface française connectée à une fonction Edge qui vérifie la session/rôle, limite l’accès aux leçons publiées accessibles, applique un quota serveur (10 requêtes/10 min et 50/24 h par utilisateur), et n’enregistre pas le texte des questions ou réponses.
- [x] Secret fournisseur uniquement côté fonction Edge; CORS en liste blanche fail-closed, réponse OPTIONS 204 sans corps, protection contre les payloads trop longs.
- [ ] La fonction n’est pas déployée/configurée; il faut une origine explicite `EDUSCHOLE_ALLOWED_ORIGINS`, `EDUAI_API_KEY`, et les secrets Supabase Edge requis. Aucune clé fournisseur n’a été fournie ni ajoutée; aucun appel fournisseur n’a été fait.

### Corrections CMS Phase 3 et contrôles

- [x] Le CMS Phase 3 peut désormais modifier les champs pédagogiques complets d’une leçon, le rattachement/curriculum d’un cours, la configuration d’une vidéo et les métadonnées d’une ressource. Le fichier privé associé à une ressource n’est pas remplacé par l’édition de ses métadonnées.
- [x] Résultats locaux : `pnpm lint` réussi; `pnpm typecheck` réussi; `pnpm test` réussi — 49 tests / 7 fichiers; `pnpm build` réussi; `git diff --check` réussi; manifeste JSON valide — 54 routes.
- [ ] Le build Vite signale un chunk JavaScript minifié de 510,84 kB (avertissement informatif, build réussi). Les parcours visuels authentifiés et intégrations backend ne sont pas testés faute d’environnement Supabase configuré.
- [ ] Tous les changements restent locaux/non commités dans cette session; aucun SQL, secret, push ou déploiement distant n’a été exécuté.


## Harmonisation locale — parcours Parent, Élève et Enseignant (autorisée le 5 décembre 2026)

Audit préalable : `EDUSCHOLE_PARCOURS_AUDIT.md`. Ne pas reconstruire les fonctionnalités existantes; conserver toutes les routes et permissions des phases antérieures. Les cases décrivent les résultats souhaités et restent ouvertes jusqu’à vérification correspondante.

### Inscription et rôles

- [ ] Le parent accède à l’inscription publique, choisit explicitement « Parent », crée un compte séparé avec email et mot de passe (ou Google seulement si déjà configuré), saisit nom, prénom et téléphone, puis se connecte à l’espace parent. L’inscription élève actuelle, son email/mot de passe, son onboarding niveau/classe/série et son accès sans liaison parentale restent opérationnels. Distinguer les informations du compte utilisateur du profil scolaire et ne pas faire créer au parent le compte de l’enfant.
- [ ] N’autoriser le déclencheur d’inscription qu’aux rôles publics nécessaires Parent ou Élève; aucune inscription ne peut attribuer enseignant ou administrateur. Aucune requête client ne peut modifier ses rôles. Une demande enseignant ne crée pas son profil actif et ne donne aucun accès enseignant.

### Liaison et tableau de bord parent

- [ ] Réutiliser le code de liaison existant : aléatoire, affiché une seule fois, valide 20 minutes, à usage unique, génération limitée à une par minute, invalidé à l’usage ou à expiration. Le parent soumet le code côté serveur; seule l’identité élève correspondante peut accepter/refuser. Ni une demande ni un code ne révèle des informations scolaires avant acceptation.
- [ ] Permettre plusieurs enfants par parent et plusieurs parents par élève, avec consentement distinct pour chaque lien, révocation par les parties autorisées, aucune consultation après révocation, et conservation de l’historique des demandes/décisions/liens.
- [ ] Sur le tableau de bord parent sans enfant, afficher exactement : « Bienvenue sur Eduschole. Pour accéder aux informations scolaires de votre enfant, vous devez d'abord associer son compte avec son autorisation. » et un bouton « Ajouter un enfant » qui mène au formulaire de code/demande déjà existant. Afficher aussi les demandes en attente.
- [ ] Avec liens actifs, afficher nombre, liste/sélecteur et fiches individuelles avec des données distinctes pour l’enfant choisi; n’exposer que profil, informations scolaires et données réelles autorisées par RLS. Montrer état vide honnête si notes, résultats, absences ou activité n’existent pas; ne pas simuler de statistiques. Prévoir les notifications et l’historique de liaison.

### Candidature et décision enseignant

- [ ] Enrichir la candidature existante pour inclure nom/prénom/email (identité liée au compte), téléphone, ville, pays, diplômes, spécialité, matières, niveaux, expérience professionnelle, présentation et motivation; permettre au candidat d’ajouter ou compléter son dossier.
- [ ] Permettre le dépôt de justificatifs professionnels dans un bucket privé dédié, avec stockage privé; candidat uniquement pour ses propres fichiers et administrateur pour l’examen. Restreindre taille, formats et chemin/identifiant à l’UUID interne; interdire l’accès public et ne pas élargir les politiques du bucket de contributions pédagogiques.
- [ ] Le candidat peut suivre les états « En attente », « En cours d’examen », « Informations complémentaires demandées », « Acceptée » ou « Refusée », consulter les décisions/motifs, et répondre aux demandes de compléments sans s’attribuer de statut.
- [ ] L’administration consulte le dossier et ses justificatifs, marque une revue, demande des compléments, accepte/refuse avec motif, et voit l’historique des décisions. Seule sa RPC protégée peut activer le rôle enseignant; les tentatives client et les comptes non approuvés restent rejetés côté serveur/RLS.

### Compatibilité et validation

- [ ] Ajouter uniquement les migrations compatibles et additives nécessaires; ne pas supprimer données/tables, remplacer le modèle Auth, désactiver RLS, modifier des identifiants ou appliquer une migration à la base distante dans cette tâche. Préserver les fonctionnalités et autres espaces existants.
- [ ] Harmoniser l’interface publique et les parcours parent/élève/enseignant/admin avec l’identité eduschole; vérifier les affichages mobiles et ordinateur. Exécuter lint, typecheck, tests et build; signaler précisément les scénarios live bloqués par l’absence de Supabase. Aucune publication, push GitHub ou déploiement Vercel sans nouvelle autorisation explicite.


## Stockage et vidéos pédagogiques — autorisé en local le 6 décembre 2026

L’audit initial et la recherche technique sont consignés dans `STOCKAGE_VIDEO_RECHERCHE.md`. Travailler uniquement dans le projet existant, préserver données, tables, routes, fonctions et références Storage; pas de migration Supabase distante, configuration de secrets, push ni déploiement avec l’autorisation actuelle.

### Médias et stockage

- [ ] Conserver Supabase pour Auth, PostgreSQL, métadonnées, exercices/résultats, RLS, ressources légères PDF/images et documents. Utiliser Cloudflare R2 pour les nouvelles vidéos volumineuses; ne pas migrer automatiquement les fichiers existants, et conserver leurs références et originaux.
- [ ] Ajouter un envoi vidéo navigateur→R2 direct, résumable multipart, avec progression, annulation et nettoyage des multipart abandonnés; les fonctions Vercel ne transportent pas les corps vidéo. Les opérations de début, partie signée, complétion, abandon, lecture et suppression vérifient l’identité Supabase, le rôle actif, le propriétaire, l’état de soumission et les autorisations avant toute URL signée ou action. Aucun secret ne figure dans l’application frontend ou les logs.
- [ ] Ajouter uniquement des métadonnées relationnelles additives pour rattacher médias et vidéos au curriculum existant (système, matière, classe, chapitre, leçon), propriétaire enseignant, format/MIME/codec, durée, taille, statut et chemin de stockage. Conserver le workflow de revue et publication admin; toute vidéo déjà soumise ou approuvée reste accessible comme auparavant.
- [ ] Lire une vidéo R2 dans un lecteur HTML5 responsive avec Range, contrôles standard, reprise persistée par la progression Phase 3, et accès uniquement après validation côté serveur du profil et de la classe. Traiter les URL signées comme des jetons porteurs et ne pas promettre une impossibilité de copie.
- [ ] Aucun transcodage, HLS, génération automatique de miniature ou qualités multiples sans service dédié, coûts documentés et confirmation utilisateur; la première version annonce clairement une seule source compatible. Les liens YouTube/Vimeo déjà publiés continuent à fonctionner.

### Ressources PDF, images et exercices

- [ ] Améliorer le parcours enseignant existant pour ajouter, consulter, éditer, remplacer et supprimer ses PDF/images/vidéos, lier aux leçons et curriculum et suivre statuts soumis/publié; chaque opération respecte propriétaire, permissions et revue admin. Utiliser Supabase Storage privé pour petits PDF/images et garder les métadonnées relationnelles.
- [ ] Améliorer la consultation élève sur mobile et ordinateur : PDF intégré si pris en charge par le navigateur, image agrandissable, ressources téléchargeables uniquement selon autorisation, et contenu vidéo protégé par URL temporaire; états vides et erreurs fidèles.
- [ ] Réutiliser le moteur Phase 4 existant pour les évaluations/questions/options/clés de réponses/tentatives/résultats/corrections; ne pas créer un second schéma d’exercices. Permettre à l’enseignant actif de créer/modifier des brouillons de questions dans son périmètre, garder les corrigés inaccessibles aux élèves avant le moment prévu, exiger une validation admin avant publication, conserver la notation et les résultats Phase 4.

### Sécurité, migration et vérification

- [ ] N’ajouter que des migrations additives, avec RLS et RPC autorisées par rôle, validations de type, taille et contenu de fichier; aucun accès à des vidéos non publiées ni aux élèves d’une autre classe, aucun rôle attribuable par le client. Ne jamais appliquer de migration sur une instance distante pendant cette étape.
- [ ] Fournir la liste des variables serveur R2/Supabase et les réglages CORS à effectuer dans Cloudflare/Vercel, sans valeur de secret dans le dépôt. L’environnement local actuel n’a ni `.env` ni `.env.local`; signaler les scénarios live Auth/RLS/Storage non testés tant que les services ne sont pas configurés.
- [ ] Tester localement build, TypeScript, lint, tests, validation de types/tailles, cycle multipart avec API mockée, progression/annulation, autorisations autorisée/refusée, lecteur HTTP Range/mock, PDF/images et responsive. Distinguer les tests locaux des tests sur le véritable site. Aucun déplacement ou effacement de ressource originale avant vérification complète.

## Orientation des parcours parent et enseignant — 15 décembre 2026
- [x] Clarifier le consentement parent, guider les étapes de liaison et différencier les erreurs RPC connues sans exposer d’identité d’élève.
- [x] Distinguer la création d’un compte parent d’une demande historique de rôle parent supplémentaire; cette dernière ne crée pas de liaison.
- [x] Rendre explicites la candidature, la revue administrative et l’activation enseignant après approbation.
- [x] Regrouper la navigation des contenus enseignant derrière « Mes contenus » tout en conservant les pages historiques accessibles.
- [x] Ajouter des tests unitaires aux messages de liaison connus et à l’étape de candidature affichée.
- [ ] Valider les scénarios complets Auth/RLS/Storage sur un projet Supabase de test avec des comptes parent, élève, enseignant et administrateur.
- [ ] La gestion complète de modification, remplacement et suppression de fichiers reste dans le chantier stockage; cette harmonisation ne la revendique pas comme achevée.
