# Recherche technique — stockage hybride EduSchole

Recherche effectuée le 6 décembre 2026 à partir des documentations officielles, avant toute modification du code.

## Décisions techniques

- Garder Supabase pour Auth, PostgreSQL, métadonnées, évaluations et RLS. Garder les buckets Supabase existants pour petits documents, images et PDF; ne pas déplacer les objets existants automatiquement.
- Réserver R2 aux nouvelles vidéos hébergées. Émettre des URLs présignées depuis un endpoint Node côté serveur, après vérification du bearer Supabase, de l'identité, du rôle enseignant actif, du brouillon propriétaire et des limites. Le navigateur téléverse directement les parties à R2 et ne voit jamais les clés R2.
- Garder le bucket privé R2; configurer CORS uniquement pour les origines de Preview/production autorisées et les méthodes nécessaires.
- Stocker le lien entre la vidéo publiée et l’objet R2 dans une table additive reliée au modèle `learning_videos` existant. Réutiliser `content_submissions` pour le cycle de revue admin; ne pas créer un deuxième catalogue de vidéos ou de leçons.
- Fournir une lecture progressive via `GetObject` avec Range et URL GET courte durée après contrôle d’accès. Les URLs signées sont des jetons porteurs; l’app ne doit pas les journaliser, et l’interface ne doit pas promettre d’empêcher toute copie.
- Aucun transcodage n’est inclus. Au départ, accepter des MP4 validés (codec/format/documentés) et servir une seule variante. Plusieurs qualités nécessiteraient un service/traitement distinct, coûts et configuration séparés.
- Réutiliser le moteur Phase 4 `assessments`/`assessment_items`/`assessment_answer_keys`/`assessment_attempts`/`assessment_answers`; étendre la propriété enseignant et le workflow de revue au lieu d’en créer un autre.

## Constats des sources

- Cloudflare documente les URLs présignées S3 pour GET/HEAD/PUT/DELETE, durée entre 1 seconde et 7 jours; elles donnent au détenteur un accès temporaire à l’objet/à l’opération et fonctionnent sur le domaine API S3. Pour le navigateur, CORS doit être configuré. Source [1].
- Cloudflare documente les uploads R2 multipart et l’usage d’URLs présignées pour éviter de faire transiter le fichier dans le Worker/le serveur. Source [2]. Les uploads incomplets doivent être terminés ou avortés; le nettoyage doit être prévu.
- R2 prend en charge `GetObject` avec Range; il peut donc servir la lecture progressive en une variante, sous réserve d’un navigateur/format lisible. Cela ne crée pas un transcodage ni des renditions. Source [3].
- Tarifs affichés par la documentation R2 au moment de la recherche : stockage Standard 0,015 USD/GB-mois, Class A 4,50 USD/million, Class B 0,36 USD/million; 10 GB-mois, 1 million Class A et 10 millions Class B inclus par mois sur Standard; pas de frais d’egress Internet R2. L’Infrequent Access facture retrieval et impose une durée minimale de 30 jours; Standard est retenu initialement pour éviter ces frais/contraintes d’accès vidéo. Source [4]. Ces chiffres doivent être revérifiés à la mise en production.
- Supabase recommande TUS pour les fichiers >6 MB, réseaux instables ou besoin de progression; taille de chunk indiquée 6 MB, et les URLs TUS individuelles expirent après 24 h. Cela peut servir de repli pour les fichiers légers, mais pas remplacer R2 pour le gros média vidéo. Source [5].
- La doc Vercel Vite indique que Vercel Functions sont possibles mais conseille une intégration backend de framework/Nitro pour Vite; limites documentées des Functions : 4,5 MB body par défaut, 20 MiB en beta sous conditions. Le choix presigned multipart direct évite ces limites. Source [6].

## Références

[1]: https://developers.cloudflare.com/r2/api/s3/presigned-urls/ "Cloudflare R2 — Presigned URLs"
[2]: https://developers.cloudflare.com/r2/objects/upload-objects/ "Cloudflare R2 — Upload objects"
[3]: https://developers.cloudflare.com/r2/api/s3/api/ "Cloudflare R2 — S3 API compatibility"
[4]: https://developers.cloudflare.com/r2/pricing/ "Cloudflare R2 — Pricing"
[5]: https://supabase.com/docs/guides/storage/uploads/resumable-uploads "Supabase Storage — Resumable uploads"
[6]: https://vercel.com/docs/frameworks/frontend/vite "Vercel — Vite and Functions"
[7]: https://vercel.com/docs/functions/limitations "Vercel — Function limits"
[8]: https://vercel.com/docs/functions/runtimes/node-js "Vercel — Node.js runtime"
