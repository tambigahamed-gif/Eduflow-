# Exigences — stockage EduSchole

## Objectif
Améliorer l’architecture de stockage existante React/Vite + Supabase + Cloudflare R2 + Vercel, sans reconstruire l’application, supprimer de données, remplacer les comptes ni altérer les URLs ou ressources déjà utilisées.

## Règles de sécurité et de périmètre
- PostgreSQL/Supabase reste le registre de métadonnées, propriétaires, statuts et autorisations; R2 reste le stockage prévu des vidéos lourdes; Supabase Storage reste celui des PDF, images et petits documents.
- Les buckets demeurent privés. Toute URL signée est temporaire et émise après authentification et vérification serveur des droits.
- Les enseignants ne publient pas eux-mêmes de contenus validés; la revue et la publication restent administratives.
- Une migration doit être additive, versionnée et testée sur une base isolée. Aucune migration distante/prod dans cette tâche.
- Ne jamais inclure de secret dans le navigateur, les logs ou le dépôt.
- Le code doit distinguer les fonctions intégrées des intégrations activées et testées réellement.
- Ne pas annoncer le cache hors ligne comme protection DRM; l’utilisateur peut copier les ressources qu’il a téléchargées.
- Aucun push ou déploiement ne se fait automatiquement à partir de cette autorisation de développement; publier uniquement selon l’autorisation explicite en cours.

## Parcours fichiers
- Enseignant : ajouter une ressource ou une vidéo par le navigateur, voir progression, annuler; permettre le remplacement/suppression dans les limites des statuts et de la propriété.
- Téléphone et ordinateur : interface responsive; mobile choisit un fichier via le sélecteur système; bureau peut déposer plusieurs petits documents.
- Vidéos : MP4, transfert direct/multipart vers R2, lecture HTTP Range via URL temporaire. La reprise après actualisation sur le même navigateur conserve l’identifiant/métadonnées du brouillon par compte et exige de re-sélectionner le même fichier; les parties reçues sont relues depuis R2. La découverte/reprise du brouillon depuis un autre appareil n’est pas encore couverte. Pas de transcodage/HLS dans ce lot.
- Ressources hors ligne : l’utilisateur peut télécharger localement uniquement des PDF publiés et autorisés, voir/supprimer ses téléchargements; données locales partitionnées par compte et vidées au changement/déconnexion. Les copies restent sous le contrôle de l’utilisateur.
- Administration : synthèse fondée sur des métadonnées vérifiables, distinguant les totaux applicatifs des métriques API R2 non disponibles.

## Validation
- Administration : métriques de métadonnées applicatives séparées des mesures physiques R2; aperçu manuel des objets vidéo anciens/non référencés sous `videos/` et des sessions multipart expirées; toute suppression d’objets exige une nouvelle comparaison, une confirmation textuelle et un inventaire complet.
- Tests unitaires/contrats pour les transitions upload, autorisations, erreurs, limites et gestion locale hors connexion.
- Exécuter lint, TypeScript, tests, build et git diff --check.
- Le remplacement/suppression complet des ressources Supabase Storage et la gestion multi-fichier bureau restent à développer.
- Aucune assertion de réussite réelle R2/Supabase/Vercel sans services et identifiants de test.
- Aucun push GitHub, déploiement, secret ni migration distante sans demande explicite applicable.

## Parcours parent et enseignant — amélioration d’orientation
- Le compte parent peut être créé directement à l’inscription publique. La liaison à un élève reste une action distincte : code généré par l’élève, demande envoyée par le parent, consentement explicite avant tout accès aux données. Les erreurs connues doivent guider l’utilisateur sans révéler l’identité ni les informations scolaires de l’élève.
- Un compte déjà existant peut conserver l’ancien parcours de demande d’un rôle parent supplémentaire; son libellé doit le distinguer clairement de la création d’un compte parent. Cette demande ne crée jamais de liaison parent-enfant.
- Pour candidater comme enseignant, l’utilisateur crée d’abord un compte de base public, transmet un dossier et attend la décision d’un administrateur. La candidature et son examen ne confèrent pas le rôle; l’approbation administrative seule active l’accès enseignant. Toute contribution reste non publiée avant revue et publication par l’administration.
- L’espace enseignant présente un point d’entrée « Mes contenus » qui permet de retrouver les flux pédagogiques actuels et historiques sans supprimer, migrer ou masquer leurs routes et données. Les évaluations restent identifiées séparément.
- Les libellés et étapes affichées doivent refléter l’état réellement connu de l’application. Un parcours considéré fonctionnel exige encore une validation d’intégration Auth/RLS/Storage avec des comptes de test sur un environnement isolé; aucun résultat local ne vaut preuve de fonctionnement Supabase live.
