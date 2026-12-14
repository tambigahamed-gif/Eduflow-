# Rapport d’implémentation — stockage EduSchole

**Date :** 14 décembre 2026
**Périmètre livré :** cache local des PDF publiés et autorisés, interface de gestion étudiante, tests locaux.

## Changements effectués

- Ajout d’un magasin IndexedDB (`src/features/learning/offlinePdfStore.ts`) qui partitionne les entrées avec le compte propriétaire et l’identifiant de ressource. Les opérations permettent d’enregistrer, lister, supprimer une ressource, ou vider les entrées d’un compte.
- Dans la bibliothèque étudiante, les PDF dont le téléchargement est autorisé sont récupérés via une URL Supabase Storage signée de courte durée, puis vérifiés (type PDF et taille attendue) avant conservation locale. L’étudiant peut voir les fichiers présents, les ouvrir/télécharger depuis cet appareil ou les supprimer.
- Les ressources autres que PDF ne sont pas proposées pour le cache hors ligne. L’interface avertit explicitement qu’il ne s’agit pas d’une protection DRM.
- À la déconnexion ou au changement de compte observé par le contexte d’authentification, un nettoyage best-effort du cache du compte précédent est déclenché. Les requêtes de liste sont également filtrées par propriétaire.
- Trois tests unitaires couvrent la partition par compte, le refus de contenu non-PDF et l’absence d’IndexedDB.

## Vérifications

- `pnpm lint` — réussi.
- `pnpm typecheck` — réussi.
- `pnpm test` — réussi, **12 fichiers / 82 tests**.
- `pnpm build` — réussi.
- `git diff --check` — réussi.

Vite signale toujours un chunk JavaScript minifié supérieur à 500 kB (environ 555,6 kB), avertissement préexistant et non lié à ce changement.

## Limites et travaux non livrés

- La reprise multipart R2 après actualisation, l’énumération/récupération des sessions et la synchronisation de progression multipart n’ont pas été ajoutées. Le transfert existant reste une session créée au démarrage et son client abandonne la session lorsqu’une erreur survient. Pas de migration SQL créée ou appliquée.
- Aucun cycle de nettoyage R2, traitement des sessions abandonnées, interface complète de remplacement/suppression des ressources enseignant ni métriques administratives de stockage n’a été livré. En l’absence d’un flux vérifié de métadonnées/aggrégats, aucune métrique R2 n’est présentée comme disponible.
- L’IndexedDB est un cache propre au navigateur/appareil, non chiffré et soumis au quota/à l’éviction du navigateur. Le retrait à la déconnexion est best-effort et ne peut pas effacer les copies exportées par l’utilisateur. La révocation ultérieure d’un droit n’efface pas automatiquement une copie déjà téléchargée; elle reste visible dans la bibliothèque locale de son compte jusqu’à suppression ou nettoyage du compte.
- Les tests n’exercent pas un vrai navigateur avec IndexedDB, Supabase Storage, R2, Vercel, mobile ou appareils physiques. Aucun test d’intégration distant, aucune migration distante et aucun déploiement n’ont eu lieu.

## Publication GitHub

Le dépôt GitHub historique `tambigahamed-gif/Eduflow-` a été identifié en lecture seule; sa branche `main` était à `09cb79cecf009f8aa514222cc5f854c792b998df`, identique au HEAD local de départ au moment de la vérification. Le remote `origin` local pointe toujours vers le dépôt de projet Manus et n’a pas été modifié. Le rapport n’affirme pas qu’un push est réalisé; l’état final de commit/push doit être confirmé après les opérations Git éventuelles.
