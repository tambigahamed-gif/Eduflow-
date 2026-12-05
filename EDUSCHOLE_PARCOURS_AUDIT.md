# Audit préalable — parcours Parent, Élève et Enseignant

Date de l’audit : 5 décembre 2026. Dépôt local `/home/ubuntu/eduflow`, branche `main`, HEAD `75d91147595a6adf95dc3f8dd6d43defeea34812`. L’arbre était propre au début de l’audit. Audit statique des sources et migrations versionnées; aucune base Supabase, Storage ou identité Auth live n’a été appelée. Aucune donnée n’a été modifiée.

## Parcours déjà présents et à préserver

- Inscription élève par email/mot de passe, confirmation d’adresse selon la configuration, puis onboarding scolaire distinct des données de compte. Le déclencheur Phase 1 crée les profils et n’attribue que le rôle `student`; l’élève peut étudier sans parent. Références : `src/features/auth/AuthPages.tsx`, `src/features/students/OnboardingPage.tsx`, `supabase/migrations/20261113200000_phase1_foundation.sql`.
- Liaison parent–élève : codes aléatoires à usage unique, hashés en base, expiration 20 minutes, cadence de génération 1 minute, invalidation/consommation côté serveur; demande parentale par code, notification élève et décision d’acceptation/refus par l’élève seulement. Parent et élève peuvent révoquer. Les relations et clés utilisent les UUID d’authentification et les lectures des profils/progrès sont restreintes par liaison active et RLS. Un parent peut associer plusieurs élèves; plusieurs parents peuvent demander chacun un lien soumis au consentement. Références : `supabase/migrations/20261114120000_phase2_user_spaces.sql`, `src/features/parents/ParentPortal.tsx`.
- Espaces parent, enseignant et admin, progression parentale fondée sur les données effectivement disponibles, sélecteur d’enfant pour les pages de détail, profils et contributions enseignant privées déjà existent.
- La demande parent/enseignant et son examen admin sont déjà côté serveur. Le RPC d’approbation enseignant attribue le rôle et crée/active le profil; aucune candidature seule ne donne l’accès enseignant. Les routes enseignant et les RPC de contribution exigent le rôle actif.
- Les tables Phase 2 activent RLS; le bucket de contributions pédagogiques est privé et sert les contributions des enseignants actifs, pas leurs justificatifs de candidature.

## Lacunes établies

1. `/register` ne propose que l’inscription étudiante et le trigger inscrit tout nouvel utilisateur comme élève. Le parent doit actuellement se connecter puis demander un rôle; il ne peut pas ouvrir un compte parent indépendant. Le profil parent ne contient pas de téléphone.
2. Le dashboard parent n’affiche pas le texte d’accueil exact demandé, ne dispose pas du bouton « Ajouter un enfant » et ne met pas en évidence le nombre d’enfants, les demandes en attente ni l’historique des liaisons; certaines vues enfant et le flux de code existent déjà et doivent être réutilisés.
3. La candidature enseignant ne demande que présentation, matières et niveaux. Le schéma ne couvre pas téléphone, ville/pays, diplômes, spécialité, expérience structurée ou motivation séparée; aucun fichier justificatif de candidature n’est conservé. Le bucket de contributions est séparé fonctionnellement et ne doit pas être élargi de façon permissive.
4. Les statuts candidature sont limités à `pending`, `approved`, `rejected`. Pas de statut « en examen » ou « compléments demandés » avec retour éditable par le candidat. L’administration n’affiche pas l’historique de décision/pièces de candidature. `review_note` est générique.
5. La page d’accueil présente encore les espaces parent/enseignant comme non actifs malgré les parcours en place.

## Baseline locale et limites

Avant modification, `pnpm typecheck`, `pnpm lint` et `pnpm test` ont réussi (8 suites, 67 tests). `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` sont absentes. Les RPC, RLS, Auth, Storage, email/Google, migrations appliquées, comptes distincts, responsive authentifié et déploiement ne peuvent être validés live. Il ne faut ni appliquer la migration, ni pousser, ni déployer dans cette tâche.

## Approche de correction minimale

Ajouter un chemin d’inscription parent explicite, mais n’autoriser côté serveur que les rôles publics `student` ou `parent`; conserver admin et enseignant hors du signup direct. Garder le parcours étudiant/onboarding intact. Ajouter les champs parent/professionnels au moyen d’une migration additive et restreindre leurs opérations avec RLS/RPC; utiliser un bucket privé distinct pour les justificatifs, avec lecture réservée au candidat propriétaire et à l’administration. Réutiliser les tables, les RPC de liaison, les routes et les profils; étendre la revue admin et les statuts en conservant l’activation enseignant exclusivement administrateur. Harmoniser le dashboard parent et la page publique sans inventer de données.

Aucune des recommandations ne vaut confirmation que les politiques, extensions de type ou migrations sont présentes en base distante; elles nécessitent des tests sur une instance de test après configuration et ordre des migrations existantes.
