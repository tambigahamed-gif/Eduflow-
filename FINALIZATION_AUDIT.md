# Eduflow / eduschole — audit de finalisation locale

**Mise à jour :** 5 décembre 2026
**Dépôt :** `tambigahamed-gif/Eduflow-`
**Branche de travail :** `main`, HEAD `92acf56` (`Ship eduschole logo as static asset`)

## Verdict

Les phases 1 à 4 sont représentées dans le code local : application publique et espaces par rôle, système pédagogique, contenus privés et CMS, évaluations/examens avec correction, et assistant EduAI côté interface/fonction Edge. La Phase 4 a été réalisée à la demande, en local uniquement.

Cela **ne signifie pas que le SaaS distant est prêt à ouvrir**. La migration Phase 4 n’a pas été appliquée, la fonction EduAI n’a pas été déployée et aucun test Auth/RLS/RPC/Storage n’a été exécuté contre un projet Supabase actif. Le dernier état Supabase rapporté pour `Eduschoole` était **INACTIVE**. Les variables frontend Supabase ne sont pas configurées dans le dépôt de cette session.

Les changements sont encore locaux/non commités. Aucun SQL distant, secret fournisseur, push GitHub ou déploiement Vercel n’a été exécuté.

## Corrections et livrables locaux

- Authentification : conservation du chemin interne demandé après connexion; protection contre les redirections externes/boucles; invalidation des chargements de profil devenus obsolètes après changement de session.
- Onboarding : remise à zéro des champs dépendants lors d’un changement de parcours; dashboard élève relié au catalogue réel et états vides honnêtes.
- Phase 3 : CMS avec édition étendue des rattachements de cours, des champs structurés complets des leçons, de la configuration des vidéos et des métadonnées de ressource. L’édition des métadonnées ne remplace pas le fichier privé.
- Phase 4 : nouveaux écrans admin/élève; tentatives sauvegardées côté serveur; corrigés privés; validation des réponses, notation automatique/manuelle, verrouillage des contenus et remontée des résultats notés vers l’activité parentale.
- Sécurité Phase 4 : cinq tables d’évaluation plus une table de quota EduAI (six tables RLS); `INSERT` d’évaluation limité aux colonnes de brouillon, à l’exclusion de `status` et `published_at`; publication réservée à une RPC de validation; contrôles serveur pour les options/réponses; quota EduAI côté serveur.
- EduAI : interface liée aux leçons publiées, fonction Edge authentifiée, liste d’origines CORS explicite en mode fail-closed, question limitée à 1 200 caractères, quota 10 requêtes/10 minutes et 50/24 heures par utilisateur. Aucune clé fournisseur n’est dans le frontend. Les questions/réponses ne sont pas conservées dans les tables Eduflow.
- La migration Phase 3 précédente avait déjà reçu des changements locaux d’audit Storage et de progression; elle doit être comparée à l’historique réel avant application, et ne doit pas être rejouée aveuglément.

Le détail Phase 4 est dans [`PHASE4_REPORT.md`](PHASE4_REPORT.md). Le suivi des tâches est dans [`TODO.md`](TODO.md). Le rapport Phase 3 antérieur reste un état historique, établi avant l’autorisation Phase 4.

## Fichiers propres à Phase 4

Ajoutés : `src/features/assessments/StudentAssessments.tsx`, `src/features/assessments/AssessmentAdmin.tsx`, `src/features/ai/EduAIAssistant.tsx`, `src/lib/phase4Migration.test.ts`, `supabase/functions/eduai-chat/index.ts` et `supabase/migrations/20261204160500_phase4_assessments_eduai.sql`.

Également modifiés pour l’intégration : `src/app/App.tsx`, `src/types/database.ts`, `src/layouts/StudentLayout.tsx`, `src/layouts/RoleLayout.tsx`, `src/features/students/StudentDashboard.tsx`, `src/features/administration/LearningAdmin.tsx`, `src/styles.css`, `public/manus-routes.json` et `TODO.md`. Les corrections locales antérieures présentes dans Git demeurent intactes.

## Vérifications relancées le 5 décembre 2026

| Contrôle | Résultat |
|---|---|
| `pnpm lint` | Réussi, aucune erreur ESLint |
| `pnpm typecheck` | Réussi |
| `pnpm test` | Réussi — 49 tests répartis dans 7 fichiers |
| `pnpm build` | Réussi; Vite affiche un avertissement informatif : chunk JS minifié de 510,84 kB |
| Parseur PostgreSQL `pglast` | 71 statements de premier niveau acceptés |
| `public/manus-routes.json` | JSON valide, 54 routes |
| `git diff --check` | Réussi |

Le parseur valide la grammaire SQL externe, mais ne compile pas les fonctions PL/pgSQL et ne valide pas les dépendances réelles du schéma cible. Les tests sont locaux/statistiques/unitaires et ne prouvent pas l’isolation RLS ou l’exécution correcte des RPC sur Supabase.

## État Git et services

Le dépôt est toujours sur `main` au commit `92acf56`; les fichiers modifiés ou ajoutés sont non commités. Les changements n’ont pas été poussés. Le workflow CI GitHub antérieurement ajouté n’a donc pas été exécuté sur ces modifications.

Aucune migration ou requête SQL n’a été exécutée contre Supabase, aucune opération Storage distante n’a eu lieu et aucune fonction Edge/Vercel n’a été déployée. Le projet `fasoflow` n’a pas été utilisé comme cible Eduflow.

## Conditions préalables à une activation réelle

1. Confirmer et réactiver le projet Supabase réellement destiné à eduschole; vérifier les migrations déjà appliquées, le schéma, les fonctions, policies, rôles et buckets.
2. Comparer la migration Phase 3 modifiée avec l’état réel; préparer, si nécessaire, une migration corrective additive distincte. Ne pas exécuter de reset, suppression, désactivation RLS ou ouverture publique des buckets.
3. Appliquer et tester Phase 3/4 d’abord sur un projet de test confirmé. Compiler les fonctions PL/pgSQL sur PostgreSQL/Supabase, puis tester publication, reprise, limite de tentatives, sauvegarde concurrente, expiration, notation manuelle, visibilité parentale et refus des accès non autorisés.
4. Configurer `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` pour le frontend. Confirmer les redirections Auth et créer le premier rôle admin par un canal Supabase propriétaire de confiance.
5. Déployer volontairement l’Edge Function après avoir vérifié ses secrets : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `EDUAI_API_KEY`, et `EDUSCHOLE_ALLOWED_ORIGINS` avec les origines exactes; `EDUAI_MODEL` est optionnel. Ne jamais exposer ces secrets dans Vite ou Git.
6. Effectuer une revue de confidentialité, consentement, rétention et exigences réglementaires adaptées aux mineurs. Les pages confidentialité/conditions présentes restent des brouillons, pas un avis juridique.
7. Après tests et validation séparée, configurer Preview Vercel. Aucun déploiement production n’est compris dans cette tâche.
