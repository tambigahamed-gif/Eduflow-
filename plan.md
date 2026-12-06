# eduschole — Plan projet (Phases 1–2 préservées; Phase 3 proposée)

## Contexte et état vérifié

eduschole est le projet React 19, TypeScript, Vite, Tailwind, React Router et Supabase JS situé dans `/home/ubuntu/eduflow`. Le dépôt local est propre sur `main`; l’application répond sur le port Preview 3000 et les diagnostics TypeScript gérés sont enregistrés. La configuration WebDev indique que `server`/`database` Manus sont désactivés, que le dépôt canonique WebDev reste géré par Manus et qu’aucune publication automatique n’est activée.

La Phase 1 fournit le site public, l’authentification et l’espace étudiant, la taxonomie scolaire initiale et sa migration. La Phase 2 ajoute les espaces parent, enseignant et administration, les soumissions, les liens parent-enfant et leurs politiques. Ces capacités et leurs routes doivent rester intactes. Le README du dépôt précise que les migrations Phase 1 et Phase 2 sont livrées mais qu’aucune n’a été appliquée sur une base réelle. Au contrôle du 16 novembre 2026, `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` sont absentes; aucune base ni Storage cible ne peut donc être testée ou modifiée dans le cadre de la proposition.

## Objectif et limites de la Phase 3

Construire uniquement le système pédagogique de contenus : taxonomie configurable, cours/leçons publiés, bibliothèque, vidéos externes, progression de lecture, favoris et historique, workflow d’administration et soumissions enseignant. Conserver les phases antérieures et rester compatible avec les parents et enseignants existants. Ne pas implémenter les examens complets, corrections, évaluations élèves ni EduAI. Les exercices déjà proposés par les enseignants restent des soumissions éditoriales; aucun moteur d’exercice n’est créé.

Les matières ne seront pas codées en dur ni limitées à un nombre fixe. La nouvelle base pourra contenir autant de pays, systèmes, matières et chapitres que l’administration en configure. Les niveaux/classes et séries déjà présents (dont CP1, CP2, CE1, CE2, CM1, CM2, 6e, 5e, 4e, 3e, 2nde, 1re, Terminale et A/C/D pour le système déjà semé) seront conservés; ils ne seront pas présentés comme un programme officiel universel. Il ne sera pas ajouté de matières de démonstration.

## Approche de données et migrations

Créer une migration Supabase versionnée, strictement additive pour les données. Elle réutilise `education_systems`, `school_levels`, `school_classes` et `school_series` au lieu de créer une deuxième taxonomie. Comme Phase 1 rend actuellement `country_code` unique dans `education_systems`, la migration ajoutera un référentiel de pays et modifiera prudemment la contrainte d’unicité de façon à permettre plusieurs systèmes éducatifs pour un même pays, sans supprimer ni réécrire les systèmes existants. Elle ajoutera une association explicite classe-série afin que les séries ne soient proposées que là où elles s’appliquent.

Référentiel configurable à ajouter :

- Pays et systèmes éducatifs, en conservant les identifiants et données existants.
- Matières par système éducatif et association matière-classe, sans liste de matières codée en dur.
- Chapitres par matière et classe, avec ordre, nom et état actif.

Modèle pédagogique prévu : cours organisés par matière-classe, leçons rattachées à un cours et à un chapitre, ressources documentaires et vidéos rattachées à une leçon ou au référentiel concerné. Les leçons stockeront les champs structurés demandés : titre, description, objectifs, introduction, explications, définitions, exemples, formules, illustrations, exercices proposés sous forme éditoriale sans tentative ni correction automatisée, résumé et points importants; elles garderont auteur, statut, décideur et dates de validation. Les ressources auront des métadonnées PostgreSQL typées (catégorie, MIME, taille, nom, chemin, droits de téléchargement et rattachement). Les vidéos stockeront titre, description, URL externe, fournisseur, miniature, durée, classe, matière, chapitre et statut; aucune vidéo ne sera hébergée par eduschole dans cette phase.

Les choix de statut seront explicites : brouillon, soumis, en examen, approuvé/publié, refusé ou archivé selon le type d’enregistrement. Des tables distinctes stockeront les favoris et la progression/reprise (position/section pour les leçons, position et état de visionnage pour les vidéos); la page de lecture sauvegardera puis restaurera la section réellement consultée. Les événements de leçon réellement terminée pourront alimenter la progression parentale Phase 2 via une opération sécurisée; ils ne créeront jamais de résultat d’exercice ou d’examen.

## Parcours et workflow

### Élève

Ajouter un catalogue de cours filtrable et recherchable selon le profil scolaire réel; pages de matière, chapitre et leçon; lecteur de leçon structuré; bibliothèque de PDF, documents, images, illustrations et fiches de révision; espace vidéo; favoris; historique et reprise. Les états vides seront honnêtes lorsque le programme ou le contenu publié n’existe pas. Les ressources seront téléchargeables uniquement si leur métadonnée et leur permission le permettent.

### Enseignant

Étendre les contributions Phase 2 pour déposer une proposition structurée de leçon/cours, ressource ou vidéo externe, l’enregistrer en brouillon et la soumettre. Présenter les états réellement enregistrés et les retours de revue. Un enseignant ne peut jamais valider, publier ou archiver du contenu; les contributions restent gratuites, sans paiement.

### Administration

Étendre l’espace admin par des interfaces de gestion du programme (pays/systèmes, niveaux/classes/séries, matières, association aux classes et chapitres) et un CMS de cours, leçons, ressources et vidéos. L’administration peut créer, modifier, organiser, examiner, approuver/publier et archiver. Les propositions des enseignants ne deviennent accessibles aux élèves qu’après une décision d’approbation explicite. Les actions et transitions importantes sont auditables. Les contenus déjà approuvés par le workflow Phase 2 ne seront pas automatiquement exposés comme leçons Phase 3 sans données structurées et validation Phase 3.

### Vidéos et stockage

La première version utilisera uniquement des URL vidéo externes explicitement prises en charge (intégration YouTube/Vimeo et, si sélectionné pendant l’implémentation, média direct HTTPS). Les domaines seront validés/allowlistés; la progression sera sauvegardée quand le lecteur fournit une position fiable. Aucun upload, stockage ou hébergement de vidéo ne sera revendiqué. Les miniatures pourront être des URL externes autorisées ou des images stockées comme ressources.

Utiliser Supabase Storage pour PDF, documents et images, et PostgreSQL pour le catalogue et les métadonnées. Garder les buckets privés. Réutiliser le bucket privé de contributions enseignant pour les dépôts en attente et établir, au besoin, un bucket privé séparé pour les ressources publiées administrativement. Les chemins d’objet et politiques distingueront brouillons/contributions non publiés des fichiers de contenus approuvés. Les lectures/téléchargements passeront par les permissions Storage et des liens signés lorsque requis; ni URL permanente publique ni clé `service_role` côté client.

## Permissions et protection des données

Toutes les nouvelles tables activeront RLS. Les référentiels actifs pourront être lus par les visiteurs/élèves selon le besoin; leur création et modification resteront réservées à l’administration. Les élèves authentifiés ne consulteront que le contenu publié compatible avec leur système et classe, ainsi que leurs propres favoris et historique. Les parents n’accéderont toujours qu’aux enfants liés et aux événements pédagogiques réels autorisés. Les enseignants actifs ne liront et ne modifieront que leurs propres soumissions encore modifiables. L’interface admin est protégée côté route, mais RLS/RPC est l’autorité; les mutations sensibles utilisent des fonctions SQL vérifiant le rôle `admin`, les transitions autorisées, et journalisent les décisions. Aucun flux public ne permet l’auto-attribution du rôle admin.

Les migrations ne supprimeront pas les tables/données des phases précédentes et ne désactiveront jamais RLS. Les migrations seront livrées avec assertions/tests statiques locaux; leur exécution sur Supabase est une opération distincte qui attend la configuration et la confirmation du projet cible. Aucun test ne fera de write/delete sur une base partagée ou inconnue.

## Structure prévue du projet

```text
src/
  app/                              # auth, routes et guards existants préservés
  features/learning/                # catalogue, matière, chapitre, leçon, bibliothèque, vidéos
  features/students/                # dashboard conservé; favoris, historique et progression
  features/teachers/                # contributions Phase 2 étendues aux contenus Phase 3
  features/administration/           # administration existante + programme et CMS
  layouts/                          # shells existants, extensions de navigation par rôle
  lib/                              # client Supabase, validations et tests statiques SQL
  types/database.ts                 # schéma généré/typé étendu sans effacer les types existants
  styles.css                        # identité partagée, nouveaux composants mobile-first
supabase/migrations/                # migration Phase 3 additive et versionnée
public/manus-routes.json            # manifeste synchronisé avec toutes les routes de pages
```

Les dépendances existantes suffisent en principe (React, TypeScript, Supabase JS, Lucide, Vitest); n’ajouter un lecteur SDK de fournisseur vidéo que si le choix final l’exige et après vérification de compatibilité. Les variables client restent les seules variables Supabase exposées au navigateur : `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY`. Pas de secret serveur nécessaire pour le parcours décrit.

## Direction visuelle conservée et appliquée

- **Mouvement :** EdTech éditoriale contemporaine, claire et rassurante, issue du nouveau logo eduschole fourni.
- **Principes :** lisibilité d’abord, mobile prioritaire, contenu hiérarchisé, états honnêtes et confiance dans les accès.
- **Couleurs :** bleu nuit `#172554` pour la structure, bleu `#2563EB` pour l’action et la navigation, orange `#F97316` pour la chaleur et les accents de marque, jaune `#FBBF24` pour les repères lumineux; vert sémantique conservé pour les validations. Blanc et gris clair préservent une lecture calme.
- **Disposition :** parcours vertical lisible sur smartphone, navigation latérale repliable sur grand écran, filtres accessibles et contenu principal dégagé; éviter les tableaux denses sur mobile.
- **Éléments signatures :** ruban de progression, accents courbes inspirés du livre du logo, petits repères de couleur par état/statut.
- **Interactions/animation :** retours d’état immédiats et explicites, lecture sauvegardable, contrôles accessibles; transitions courtes et discrètes respectant `prefers-reduced-motion`.
- **Typographie :** Inter ou police système équivalente pour l’interface; titres sobres en échelle régulière, textes de leçon généreusement espacés et largeur de lecture maîtrisée.
- **Essence de marque :** « La plateforme qui relie programmes structurés, leçons accessibles et ressources vérifiées pour les élèves et leurs accompagnants. » Personnalité : claire, encourageante, fiable.
- **Voix :** directe, bienveillante, non infantilisante. Exemples : « Reprends là où tu t’étais arrêté. » « Cette leçon n’est pas encore publiée. »
- **Logo :** réutiliser le nouveau logo eduschole fourni et ses motifs de livre ouvert/cap; décliner le symbole en favicon sans le remplacer par un pictogramme générique.
- **Couleur signature :** bleu eduschole `#2563EB`, accompagné du bleu nuit, de l’orange et du jaune du logo.

## Renommage et identité eduschole

Mettre à jour le nom produit et son slogan dans l’interface, les espaces par rôle, les pages publiques, les descriptions accessibles, le manifeste de routes et les métadonnées. Intégrer le logo utilisateur et une icône favicon issue du même symbole. Conserver tout le code métier, les comptes, les identifiants Storage/Supabase et les données; aucune migration, suppression ou reconstruction de projet n’est autorisée. Valider les vues responsive sur mobile et ordinateur ainsi que lint, types, tests et build.

## Préconditions et limites d’intégration

Au dernier contrôle, les deux paramètres Supabase sont absents, le dépôt indique que les migrations précédentes ne sont pas appliquées et il n’existe pas de base/Storage de test confirmé. La phase peut être codée et contrôlée localement sans cela, mais inscription/connexion, politiques RLS, Storage, cours avec données réelles et tests d’accès par rôles resteront non vérifiés en live jusqu’à configuration de Supabase et application ordonnée des migrations 1, 2 puis 3 sur l’instance eduschole vérifiée. Aucun déploiement Vercel ou publication publique n’est inclus dans cette phase.


## Harmonisation des parcours Parent, Élève et Enseignant — autorisée localement le 5 décembre 2026

### État de départ

L’audit préalable est consigné dans `EDUSCHOLE_PARCOURS_AUDIT.md`. Le parcours élève, les liaisons code/consentement et les protections RLS/RPC Phase 2 existent et sont conservés; l’inscription parent autonome, les informations parentales détaillées, l’enrichissement de candidature enseignant et les justificatifs privés sont incomplets. Le dépôt local est propre à `75d91147595a6adf95dc3f8dd6d43defeea34812`. Les diagnostics TypeScript gérés sont enregistrés; les contrôles initiaux `pnpm typecheck`, `pnpm lint` et `pnpm test` passent (67 tests). Les deux variables client Supabase sont absentes.

### Architecture et choix d’implémentation

Réutiliser le modèle `profiles`/`student_profiles` et le déclencheur d’authentification existant; étendre celui-ci par une migration additive de sorte qu’un signup public demande uniquement un compte `student` (parcours actuel) ou `parent`, sans jamais accepter teacher/admin. Stocker téléphone dans le profil parent et conserver identité de compte dans `profiles`. Ne pas exiger de compte enfant créé par le parent. Ne pas changer les RPC de code/consentement/décision/révocation ni leurs règles de durée/usage.

Étendre `role_applications` plutôt que remplacer les tables : ajouter les champs professionnels et personnels enseignant, un statut d’examen et de complément, et un historique append-only des décisions. Les fichiers justificatifs seront séparés des contributions pédagogiques dans un bucket privé dédié; objets indexés par UUID du candidat, téléchargements réservés au candidat concerné et à l’admin, taille/type restreints, aucune URL publique. Le parcours candidat peut modifier les informations et envoyer les compléments, mais seule l’administration peut changer de statut, accepter/refuser et activer le rôle; un statut ou fichier seul ne donne aucun privilège.

Étendre le tableau de bord parent avec texte d’accueil exact, état vide et bouton « Ajouter un enfant », réutiliser les flux d’association, rendre visibles compte d’enfants, liens/demandes et accès aux détails. Afficher uniquement les données scolaires déjà autorisées par les RLS et déjà enregistrées. Harmoniser la page publique avec la disponibilité réelle des espaces sans prétendre à une configuration backend active.

### Structure du projet réutilisée

- `src/features/auth/` : choix parent/élève lors de l’inscription et métadonnées nécessaires au déclencheur serveur.
- `src/features/parents/` : dashboard, ajout/code et vues existantes, sans reconstruction de la liaison.
- `src/features/access/` : candidature, compléments et suivi de statut.
- `src/features/administration/` : revue admin, documents et historique des décisions.
- `src/types/database.ts` : étendre les types existants; conserver les autres types générés.
- `supabase/migrations/` : unique migration strictement additive pour colonnes/statuts/RPC/RLS/bucket et journal de revue; non appliquée dans cette tâche.

Le test en direct nécessitera les valeurs de configuration Supabase, l’application contrôlée des migrations antérieures et nouvelle, puis des comptes de test distincts. Pas de push GitHub, de migration distante ni de déploiement Vercel autorisé.

## Stockage média, vidéos et exercices — autorisés en local le 6 décembre 2026

### État et architecture réutilisée

L’audit en lecture seule confirme que Phase 3 possède déjà `learning_resources`, `learning_videos`, `learning_lessons`, les politiques RLS, des buckets privés Supabase et la progression/reprise vidéo. Les vidéos élèves sont actuellement des liens YouTube/Vimeo via `ExternalVideoPlayer`; les contributions enseignant de la Phase 2 acceptent des PDF/MP4/WebM jusqu’à 50 MiB dans `eduflow-teacher-contributions`, tandis que l’éditeur Phase 3 accepte des ressources/documents jusqu’à 50 MiB et des vidéos externes, toutes en brouillon puis revue admin. Les évaluations Phase 4 ont déjà un modèle questions/réponses/tentatives/correction; ne pas créer un deuxième moteur. Aucun paramètre Supabase local (`.env`, `.env.local`) n’est présent, donc aucune mutation distante ni validation réelle de permissions n’est possible dans ce travail.

### Choix média

Conserver Supabase Auth, PostgreSQL, RLS, les buckets et fichiers historiques; ne pas migrer/effacer les objets existants. Ajouter R2 pour les nouvelles vidéos pédagogiques téléversées uniquement. Ajouter des fonctions Node.js sous `api/` (Vercel), le navigateur téléverse directement les parties multipart à R2 via des URLs présignées de courte durée. Les fonctions vérifient le JWT auprès de Supabase et valident rôle enseignant actif, propriétaire, brouillon et quotas avant de créer, finaliser, annuler, signer la lecture ou supprimer. Les secrets Supabase admin et R2 restent uniquement côté serveur; aucun proxy des corps vidéo à travers Vercel.

Les métadonnées R2 sont ajoutées en tables relationnelles connectées aux vidéos/contributions existantes; cycle enseignant brouillon → soumis → décision administrateur conservé. Les PDF/images légers restent dans Storage Supabase. Le lecteur HTML5 utilise Range avec un GET temporairement signé; la progression continue d’utiliser la RPC existante. Le premier périmètre accepte une source MP4 adaptée au web et une seule qualité : R2 ne transcode pas. Le transcodage, HLS et renditions ne sont pas ajoutés sans budget et validation séparés. Une source technique officielle et ses prix datés sont consignés dans `STOCKAGE_VIDEO_RECHERCHE.md`.

### Exercices et ressources

Étendre le workflow Phase 4 à la création enseignant et à la revue admin sur les tables/RPC `assessments`, éléments/questions, clés de réponse, tentatives et réponses existantes. Les enseignants ne peuvent pas lire/modifier les corrigés protégés ni publier eux-mêmes; résultats et droits existants demeurent. Améliorer les formulaires élève/enseignant pour PDF et images, édition/remplacement/suppression conditionnés par propriétaire/statut, lecteur PDF intégré si le navigateur le prend en charge, affichage d’images agrandissables, téléchargements soumis à `downloadable` et aux vérifications serveur existantes.

### Structure réutilisée/ajoutée

- `api/index.ts`, `api/_lib/` : endpoints Vercel et vérifications Auth/RLS/permissions R2; aucune donnée fichier dans les body Function.
- `src/features/teachers/` : upload reprenable multipart et gestion de ses propositions; pas de publication enseignant.
- `src/features/learning/` : lecteur vidéo local Range, aperçus PDF/images et contrôles mobile; conserver le lecteur externe existant.
- `src/features/assessments/` : étendre les outils existants de création d’évaluations et de tentatives.
- `supabase/migrations/` et `src/types/database.ts` : migration strictement additive et types alignés.

Toute migration Supabase reste locale/non exécutée. Les valeurs `.env`/Vercel Cloudflare, la configuration des CORS, bucket et clés doivent être fournies/configurées par l’utilisateur après revue; aucune migration distante, opération destructive, publication ni déploiement n’est autorisé par cette confirmation.
