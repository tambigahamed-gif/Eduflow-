import { createClient } from '@supabase/supabase-js';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const PART_BYTES = 8 * 1024 * 1024;
const MAX_PARTS = 10_000;
const FILENAME = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,179}\.mp4$/i;
type JsonObject = Record<string, unknown>;
type UploadSession = { id: string; file_id: string; submission_id: string; teacher_user_id: string; multipart_upload_id: string; object_key: string | null; status: string; expires_at: string };
type VideoFile = { id: string; submission_id: string; video_id: string | null; object_key: string; original_filename: string; mime_type: string; file_size: number; status: string };

const json = (body: JsonObject, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private', 'x-content-type-options': 'nosniff' },
});
const fail = (message: string, status = 400) => json({ error: message }, status);
const env = (name: string, fallback?: string) => process.env[name] || (fallback ? process.env[fallback] : '') || '';
function clients() {
  const supabaseUrl = env('SUPABASE_URL', 'VITE_SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY') || env('VITE_SUPABASE_PUBLISHABLE_KEY') || env('VITE_SUPABASE_ANON_KEY');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const accountId = env('R2_ACCOUNT_ID');
  const bucket = env('R2_BUCKET_NAME');
  const accessKey = env('R2_ACCESS_KEY_ID');
  const secretKey = env('R2_SECRET_ACCESS_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey || !accountId || !bucket || !accessKey || !secretKey) throw new Error('Configuration serveur Supabase/R2 incomplète.');
  return {
    bucket,
    userClient: (token: string) => createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } }),
    admin: createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    s3: new S3Client({ region: 'auto', endpoint: `https://${accountId}.r2.cloudflarestorage.com`, credentials: { accessKeyId: accessKey, secretAccessKey: secretKey } }),
  };
}
function bearer(request: Request) {
  const match = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? '';
}
async function bodyOf(request: Request): Promise<JsonObject> {
  const value: unknown = await request.json();
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}
function safeFileName(value: unknown) {
  const name = typeof value === 'string'
    ? value.normalize('NFKC').replace(/[\\/]/g, '_').split('').map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127 ? '_' : char;
    }).join('').trim()
    : '';
  return FILENAME.test(name) ? name : '';
}
function configuredOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const allow = env('EDUSCHOLE_APP_ORIGINS').split(',').map((item) => item.trim()).filter(Boolean);
  return allow.includes(origin) ? origin : null;
}
async function identity(request: Request) {
  const token = bearer(request);
  if (!token) throw Object.assign(new Error('Session requise.'), { status: 401 });
  const context = clients();
  const userClient = context.userClient(token);
  const { data, error } = await userClient.auth.getUser(token);
  if (error || !data.user) throw Object.assign(new Error('Session invalide ou expirée.'), { status: 401 });
  return { ...context, userClient, userId: data.user.id };
}
async function requireTeacher(ctx: Awaited<ReturnType<typeof identity>>) {
  const [role, profile] = await Promise.all([
    ctx.admin.from('user_roles').select('role').eq('user_id', ctx.userId).eq('role', 'teacher').maybeSingle(),
    ctx.admin.from('teacher_profiles').select('is_active').eq('user_id', ctx.userId).maybeSingle(),
  ]);
  if (role.error || profile.error) throw new Error('Impossible de vérifier le profil enseignant.');
  if (!role.data || profile.data?.is_active !== true) throw Object.assign(new Error('Profil enseignant actif requis.'), { status: 403 });
}
async function requireAdmin(ctx: Awaited<ReturnType<typeof identity>>) {
  const { data, error } = await ctx.admin.from('user_roles').select('role').eq('user_id', ctx.userId).eq('role', 'admin').maybeSingle();
  if (error) throw new Error('Impossible de vérifier les droits administrateur.');
  if (!data) throw Object.assign(new Error('Accès réservé à l’administration.'), { status: 403 });
}
function isMissingUpload(cause: unknown) { return cause instanceof Error && 'name' in cause && ['NoSuchUpload', 'NotFound'].includes(String(cause.name)); }
async function abortMultipart(ctx: Awaited<ReturnType<typeof identity>>, objectKey: string, uploadId: string) {
  try { await ctx.s3.send(new AbortMultipartUploadCommand({ Bucket: ctx.bucket, Key: objectKey, UploadId: uploadId })); }
  catch (cause) { if (!isMissingUpload(cause)) throw cause; }
}
async function teacherSubmission(ctx: Awaited<ReturnType<typeof identity>>, submissionId: unknown) {
  if (typeof submissionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(submissionId)) throw new Error('Identifiant de soumission invalide.');
  await requireTeacher(ctx);
  const { data, error } = await ctx.admin.from('content_submissions').select('id,teacher_user_id,content_type,status').eq('id', submissionId).maybeSingle();
  if (error) throw new Error('Impossible de vérifier la soumission.');
  if (!data || data.teacher_user_id !== ctx.userId || data.content_type !== 'video' || data.status !== 'draft') throw Object.assign(new Error('Brouillon vidéo introuvable ou non modifiable.'), { status: 403 });
  return data;
}
async function begin(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const submission = await teacherSubmission(ctx, body.submissionId);
  const fileName = safeFileName(body.fileName);
  const fileSize = Number(body.fileSize);
  const fileLastModified = Number(body.fileLastModified);
  if (!fileName || body.mimeType !== 'video/mp4' || !Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_BYTES || !Number.isSafeInteger(fileLastModified) || fileLastModified < 0) throw new Error('Choisissez un fichier MP4 valide de 1 octet à 2 GiB maximum.');
  const objectKey = `videos/${ctx.userId}/${submission.id}/${crypto.randomUUID()}.mp4`;
  const { data: existing, error: existingError } = await ctx.admin.from('learning_video_files').select('id,video_id,status,object_key').eq('submission_id', submission.id).maybeSingle();
  if (existingError) throw new Error('Impossible de préparer le média.');
  if (existing?.video_id) throw Object.assign(new Error('Cette vidéo est déjà liée à un contenu validé.'), { status: 409 });
  if (existing?.status === 'uploaded' || existing?.status === 'approved') throw Object.assign(new Error('Le fichier vidéo est déjà téléversé; recharge le brouillon pour finaliser son enregistrement sans refaire le transfert.'), { status: 409 });
  const now = new Date().toISOString();
  const { data: expired, error: expiredError } = await ctx.admin.from('learning_video_upload_sessions').select('id,multipart_upload_id,object_key').eq('submission_id', submission.id).eq('teacher_user_id', ctx.userId).eq('status', 'uploading').lt('expires_at', now);
  if (expiredError) throw new Error('Impossible de fermer une ancienne session vidéo expirée.');
  for (const oldSession of expired ?? []) {
    const oldKey = oldSession.object_key ?? existing?.object_key;
    if (!oldKey) throw new Error('Impossible d’identifier l’objet de la session vidéo expirée.');
    await abortMultipart(ctx, oldKey, oldSession.multipart_upload_id);
    const { error } = await ctx.admin.from('learning_video_upload_sessions').update({ status: 'expired', updated_at: now }).eq('id', oldSession.id).eq('status', 'uploading');
    if (error) throw new Error('La session expirée n’a pas pu être marquée avant le nouvel envoi.');
  }
  const started = await ctx.s3.send(new CreateMultipartUploadCommand({ Bucket: ctx.bucket, Key: objectKey, ContentType: 'video/mp4' }));
  if (!started.UploadId) throw new Error('R2 n’a pas créé la session multipart.');
  const { data: file, error: fileError } = await ctx.admin.from('learning_video_files').upsert({
    ...(existing?.id ? { id: existing.id } : {}), submission_id: submission.id, video_id: null, object_key: objectKey,
    original_filename: fileName, mime_type: 'video/mp4', file_size: fileSize, file_last_modified: fileLastModified, status: 'uploading', updated_at: new Date().toISOString(),
  }, { onConflict: 'submission_id' }).select('id').single();
  if (fileError || !file) {
    await ctx.s3.send(new AbortMultipartUploadCommand({ Bucket: ctx.bucket, Key: objectKey, UploadId: started.UploadId }));
    throw new Error('Impossible d’enregistrer la session vidéo.');
  }
  const { data: session, error: sessionError } = await ctx.admin.from('learning_video_upload_sessions').insert({
    file_id: file.id, submission_id: submission.id, teacher_user_id: ctx.userId, multipart_upload_id: started.UploadId, object_key: objectKey,
  }).select('id').single();
  if (sessionError || !session) {
    await ctx.s3.send(new AbortMultipartUploadCommand({ Bucket: ctx.bucket, Key: objectKey, UploadId: started.UploadId }));
    throw new Error('Impossible d’enregistrer la session multipart.');
  }
  return json({ sessionId: session.id, fileId: file.id, partSize: PART_BYTES });
}
async function resume(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const submission = await teacherSubmission(ctx, body.submissionId);
  const fileName = safeFileName(body.fileName);
  const fileSize = Number(body.fileSize);
  const fileLastModified = Number(body.fileLastModified);
  if (!fileName || body.mimeType !== 'video/mp4' || !Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_BYTES || !Number.isSafeInteger(fileLastModified) || fileLastModified < 0) throw new Error('Choisissez un fichier MP4 valide de 1 octet à 2 GiB maximum.');
  const { data: session, error: sessionError } = await ctx.admin.from('learning_video_upload_sessions').select('id,file_id,multipart_upload_id,expires_at,object_key').eq('submission_id', submission.id).eq('teacher_user_id', ctx.userId).eq('status', 'uploading').gt('expires_at', new Date().toISOString()).maybeSingle();
  if (sessionError) throw new Error('Impossible de vérifier la session multipart.');
  if (!session) {
    const { data: completed, error: completedError } = await ctx.admin.from('learning_video_files').select('id,object_key,original_filename,mime_type,file_size,file_last_modified,status,video_id').eq('submission_id', submission.id).maybeSingle();
    if (completedError) throw new Error('Impossible de vérifier le fichier vidéo déjà reçu.');
    if (completed?.status === 'uploaded' && !completed.video_id) {
      if (completed.original_filename !== fileName || completed.mime_type !== body.mimeType || Number(completed.file_size) !== fileSize || completed.file_last_modified === null || Number(completed.file_last_modified) !== fileLastModified) return fail('Le fichier sélectionné ne correspond pas au MP4 déjà téléversé.', 409);
      return json({ exists: false, completed: true, fileId: completed.id, objectKey: completed.object_key, fileName: completed.original_filename, mimeType: completed.mime_type, fileSize: Number(completed.file_size) });
    }
    return json({ exists: false });
  }
  const { data: file, error: fileError } = await ctx.admin.from('learning_video_files').select('object_key,original_filename,mime_type,file_size,file_last_modified').eq('id', session.file_id).eq('submission_id', submission.id).single();
  if (fileError || !file) throw new Error('Fichier multipart introuvable.');
  if (file.original_filename !== fileName || file.mime_type !== body.mimeType || Number(file.file_size) !== fileSize || file.file_last_modified === null || Number(file.file_last_modified) !== fileLastModified) return fail('Le fichier sélectionné ne correspond pas à la session multipart à reprendre.', 409);
  const listed = await ctx.s3.send(new ListPartsCommand({ Bucket: ctx.bucket, Key: session.object_key ?? file.object_key, UploadId: session.multipart_upload_id, MaxParts: MAX_PARTS }));
  return json({ exists: true, sessionId: session.id, fileName: file.original_filename, mimeType: file.mime_type, fileSize: Number(file.file_size), fileLastModified: Number(file.file_last_modified), partSize: PART_BYTES, parts: (listed.Parts ?? []).map((part) => ({ PartNumber: part.PartNumber, ETag: part.ETag, Size: part.Size })) });
}
async function ownedSession(ctx: Awaited<ReturnType<typeof identity>>, sessionId: unknown) {
  if (typeof sessionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(sessionId)) throw new Error('Session multipart invalide.');
  await requireTeacher(ctx);
  const { data, error } = await ctx.admin.from('learning_video_upload_sessions').select('*').eq('id', sessionId).eq('teacher_user_id', ctx.userId).maybeSingle();
  if (error) throw new Error('Impossible de vérifier la session multipart.');
  if (!data || data.status !== 'uploading' || new Date(data.expires_at).getTime() < Date.now()) throw Object.assign(new Error('Session terminée ou expirée.'), { status: 410 });
  return data as UploadSession;
}
async function signPart(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const session = await ownedSession(ctx, body.sessionId);
  const partNumber = Number(body.partNumber);
  const { data: file, error } = await ctx.admin.from('learning_video_files').select('object_key,file_size').eq('id', session.file_id).single();
  if (error || !file) throw new Error('Fichier multipart introuvable.');
  const partsCount = Math.ceil(Number(file.file_size) / PART_BYTES);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > Math.min(MAX_PARTS, partsCount)) throw new Error('Numéro de partie invalide.');
  const url = await getSignedUrl(ctx.s3, new UploadPartCommand({ Bucket: ctx.bucket, Key: session.object_key ?? file.object_key, UploadId: session.multipart_upload_id, PartNumber: partNumber }), { expiresIn: 900 });
  return json({ url, partNumber });
}
async function complete(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const session = await ownedSession(ctx, body.sessionId);
  const partsInput = Array.isArray(body.parts) ? body.parts : [];
  if (!partsInput.length || partsInput.length > MAX_PARTS) throw new Error('Liste de parties invalide.');
  const parts = partsInput.map((part) => {
    const item = part && typeof part === 'object' ? part as Record<string, unknown> : {};
    const partNumber = Number(item.partNumber);
    const eTag = typeof item.ETag === 'string' ? item.ETag.replaceAll('"', '') : '';
    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_PARTS || !/^[\da-f-]{16,80}$/i.test(eTag)) throw new Error('Une partie téléversée est invalide.');
    return { PartNumber: partNumber, ETag: eTag };
  }).sort((a, b) => a.PartNumber - b.PartNumber);
  if (parts.some((part, index) => part.PartNumber !== index + 1)) throw new Error('Les parties doivent être complètes, uniques et ordonnées.');
  const { data: file, error } = await ctx.admin.from('learning_video_files').select('*').eq('id', session.file_id).single();
  if (error || !file) throw new Error('Fichier multipart introuvable.');
  const videoFile = file as VideoFile;
  const objectKey = session.object_key ?? videoFile.object_key;
  await ctx.s3.send(new CompleteMultipartUploadCommand({ Bucket: ctx.bucket, Key: objectKey, UploadId: session.multipart_upload_id, MultipartUpload: { Parts: parts } }));
  const head = await ctx.s3.send(new HeadObjectCommand({ Bucket: ctx.bucket, Key: objectKey }));
  if (head.ContentLength !== videoFile.file_size || head.ContentType !== 'video/mp4') {
    throw new Error('La taille ou le type du média ne correspond pas au fichier déclaré.');
  }
  const sample = await ctx.s3.send(new GetObjectCommand({ Bucket: ctx.bucket, Key: objectKey, Range: 'bytes=0-63' }));
  const bytes = await sample.Body?.transformToByteArray();
  if (!bytes || bytes.length < 8 || Buffer.from(bytes).subarray(4, 8).toString('ascii') !== 'ftyp') throw new Error('Le fichier ne contient pas une signature MP4 reconnue.');
  const now = new Date().toISOString();
  const [sessionUpdate, fileUpdate] = await Promise.all([
    ctx.admin.from('learning_video_upload_sessions').update({ status: 'completed', updated_at: now }).eq('id', session.id).eq('status', 'uploading'),
    ctx.admin.from('learning_video_files').update({ status: 'uploaded', updated_at: now }).eq('id', videoFile.id).eq('status', 'uploading'),
  ]);
  if (sessionUpdate.error || fileUpdate.error) throw new Error('Le média a été téléversé, mais son état de validation n’a pas pu être enregistré.');
  return json({ uploaded: true, fileId: videoFile.id, objectKey, fileName: videoFile.original_filename, mimeType: videoFile.mime_type, fileSize: videoFile.file_size });
}
async function abort(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const session = await ownedSession(ctx, body.sessionId);
  const { data: file, error } = await ctx.admin.from('learning_video_files').select('object_key').eq('id', session.file_id).single();
  if (error || !file) throw new Error('Fichier multipart introuvable.');
  await ctx.s3.send(new AbortMultipartUploadCommand({ Bucket: ctx.bucket, Key: session.object_key ?? file.object_key, UploadId: session.multipart_upload_id }));
  const now = new Date().toISOString();
  const { error: updateError } = await ctx.admin.from('learning_video_upload_sessions').update({ status: 'aborted', updated_at: now }).eq('id', session.id);
  if (updateError) throw new Error('L’upload est annulé chez R2, mais la session n’a pas pu être actualisée.');
  return json({ aborted: true });
}
async function deleteDraftVideo(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const submission = await teacherSubmission(ctx, body.submissionId);
  const { data: file, error } = await ctx.admin.from('learning_video_files').select('id,video_id,object_key,status').eq('submission_id', submission.id).maybeSingle();
  if (error) throw new Error('Impossible de vérifier le fichier vidéo.');
  if (!file || file.video_id || !['uploading','uploaded'].includes(file.status)) throw Object.assign(new Error('Aucun fichier vidéo de brouillon supprimable.'), { status: 404 });
  const { data: sessions, error: sessionError } = await ctx.admin.from('learning_video_upload_sessions').select('multipart_upload_id,status,object_key').eq('file_id', file.id).eq('status', 'uploading');
  if (sessionError) throw new Error('Impossible de vérifier les sessions multipart.');
  await Promise.all((sessions ?? []).map((session) => ctx.s3.send(new AbortMultipartUploadCommand({ Bucket: ctx.bucket, Key: session.object_key ?? file.object_key, UploadId: session.multipart_upload_id }))));
  if (file.status === 'uploaded') await ctx.s3.send(new DeleteObjectCommand({ Bucket: ctx.bucket, Key: file.object_key }));
  const { error: deleteError } = await ctx.admin.from('learning_video_files').delete().eq('id', file.id).is('video_id', null);
  if (deleteError) throw new Error('Impossible de supprimer la référence privée du brouillon.');
  return json({ deleted: true });
}
async function storageMetrics(request: Request) {
  const ctx = await identity(request);
  await requireAdmin(ctx);
  const { data, error, count } = await ctx.admin.from('learning_video_files').select('file_size,status,video_id', { count: 'exact' }).order('created_at', { ascending: false }).limit(10000);
  if (error) throw new Error('Impossible de lire les métadonnées de stockage vidéo.');
  const rows = data ?? [];
  const totalRows = count ?? rows.length;
  const uploaded = rows.filter((file) => ['uploaded', 'approved'].includes(file.status));
  return json({
    source: 'learning_video_files metadata',
    observedAt: new Date().toISOString(),
    returnedRows: rows.length,
    totalRows,
    truncatedAtLimit: totalRows > rows.length,
    counts: { all: totalRows, uploading: rows.filter((file) => file.status === 'uploading').length, uploaded: rows.filter((file) => file.status === 'uploaded').length, approved: rows.filter((file) => file.status === 'approved').length, archived: rows.filter((file) => file.status === 'archived').length },
    metadataBytes: uploaded.reduce((sum, file) => sum + Number(file.file_size || 0), 0),
    linkedRows: uploaded.filter((file) => Boolean(file.video_id)).length,
    physicalBucketMeasured: false,
  });
}
async function expiredSessions(ctx: Awaited<ReturnType<typeof identity>>) {
  const now = new Date().toISOString();
  const { data: sessions, error } = await ctx.admin.from('learning_video_upload_sessions').select('id,file_id,submission_id,multipart_upload_id,object_key,expires_at').eq('status', 'uploading').lt('expires_at', now).order('expires_at').limit(500);
  if (error) throw new Error('Impossible de lister les sessions multipart expirées.');
  const rows = sessions ?? [];
  const fileIds = [...new Set(rows.map((session) => session.file_id))];
  const { data: files, error: fileError } = fileIds.length ? await ctx.admin.from('learning_video_files').select('id,object_key').in('id', fileIds) : { data: [], error: null };
  if (fileError) throw new Error('Impossible de vérifier les clés des fichiers multipart.');
  const keys = new Map((files ?? []).map((file) => [file.id, file.object_key]));
  if (rows.some((session) => !session.object_key && !keys.has(session.file_id))) throw new Error('Une session expirée ne possède pas de fichier vidéo associé.');
  return rows.map((session) => ({ ...session, object_key: session.object_key ?? keys.get(session.file_id)! }));
}
async function cleanupExpired(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  await requireAdmin(ctx);
  const items = await expiredSessions(ctx);
  if (body.confirmation !== 'NETTOYER_LES_SESSIONS_EXPIREES') return json({ dryRun: true, candidates: items.length, limit: 500, effects: 'Interrompra les sessions multipart expirées uniquement; les objets finalisés ne seront pas supprimés.' });
  let cleaned = 0;
  const failures: string[] = [];
  for (const session of items) {
    try {
      await abortMultipart(ctx, session.object_key, session.multipart_upload_id);
      const { error } = await ctx.admin.from('learning_video_upload_sessions').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('id', session.id).eq('status', 'uploading');
      if (error) throw error;
      cleaned += 1;
    } catch { failures.push(session.id); }
  }
  return json({ dryRun: false, cleaned, failed: failures.length, failedSessionIds: failures, objectDeletionPerformed: false });
}
async function scanOrphanObjects(ctx: Awaited<ReturnType<typeof identity>>) {
  const { data: refs, error: refsError, count: refCount } = await ctx.admin.from('learning_video_files').select('object_key', { count: 'exact' }).limit(10000);
  if (refsError) throw new Error('Impossible de recouper l’inventaire R2 avec les références applicatives.');
  const referencesTruncated = (refs ?? []).length === 10000 || (refCount ?? 0) > (refs ?? []).length;
  const known = new Set((refs ?? []).map((row) => row.object_key));
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const candidates: Array<{ key: string; size: number; lastModified: number }> = [];
  let scanned = 0;
  let token: string | undefined;
  let pages = 0;
  do {
    const listed = await ctx.s3.send(new ListObjectsV2Command({ Bucket: ctx.bucket, Prefix: 'videos/', MaxKeys: 1000, ...(token ? { ContinuationToken: token } : {}) }));
    pages += 1;
    for (const object of listed.Contents ?? []) {
      if (!object.Key?.startsWith('videos/')) continue;
      scanned += 1;
      const lastModified = object.LastModified?.getTime() ?? 0;
      if (!known.has(object.Key) && lastModified > 0 && lastModified < cutoff) candidates.push({ key: object.Key, size: Number(object.Size ?? 0), lastModified });
    }
    token = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (token && pages < 5);
  candidates.sort((a, b) => a.lastModified - b.lastModified);
  return { candidates, scanned, referencesTruncated, listingTruncated: Boolean(token) };
}
async function cleanupOrphanObjects(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  await requireAdmin(ctx);
  const scan = await scanOrphanObjects(ctx);
  const candidateBytes = scan.candidates.reduce((sum, item) => sum + item.size, 0);
  if (body.confirmation !== 'SUPPRIMER_LES_OBJETS_VIDEO_ORPHELINS') return json({ dryRun: true, candidates: scan.candidates.length, candidateBytes, scanned: scan.scanned, listingTruncated: scan.listingTruncated, referencesTruncated: scan.referencesTruncated, ageThresholdDays: 7, deletionLimit: 100 });
  if (scan.listingTruncated || scan.referencesTruncated) return fail('Inventaire incomplet : aucune suppression autorisée tant que les listes sont tronquées.', 409);
  const { data: latestRefs, error: latestError, count: latestRefCount } = await ctx.admin.from('learning_video_files').select('object_key', { count: 'exact' }).limit(10000);
  if (latestError || (latestRefs ?? []).length === 10000 || (latestRefCount ?? 0) > (latestRefs ?? []).length) throw new Error('Les références ont changé ou dépassent la limite; relancez la simulation avant toute suppression.');
  const latestKnown = new Set((latestRefs ?? []).map((row) => row.object_key));
  let deleted = 0;
  let deletedBytes = 0;
  let skippedReferenced = 0;
  for (const object of scan.candidates) {
    if (latestKnown.has(object.key)) { skippedReferenced += 1; continue; }
    if (deleted >= 100) break;
    await ctx.s3.send(new DeleteObjectCommand({ Bucket: ctx.bucket, Key: object.key }));
    deleted += 1;
    deletedBytes += object.size;
  }
  return json({ dryRun: false, deleted, deletedBytes, skippedReferenced, deletionLimit: 100 });
}
async function review(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const submissionId = typeof body.submissionId === 'string' ? body.submissionId : '';
  if (!/^[0-9a-f-]{36}$/i.test(submissionId)) throw new Error('Soumission vidéo invalide.');
  const [role, submission] = await Promise.all([
    ctx.admin.from('user_roles').select('role').eq('user_id', ctx.userId).eq('role', 'admin').maybeSingle(),
    ctx.admin.from('content_submissions').select('id,status,content_type').eq('id', submissionId).maybeSingle(),
  ]);
  if (role.error || submission.error) throw new Error('Impossible de vérifier les droits de revue.');
  if (!role.data) throw Object.assign(new Error('Accès réservé à l’administration.'), { status: 403 });
  if (!submission.data || submission.data.content_type !== 'video' || !['submitted','in_review'].includes(submission.data.status)) throw Object.assign(new Error('Cette contribution n’est pas disponible pour la revue.'), { status: 404 });
  const { data: file, error } = await ctx.admin.from('learning_video_files').select('object_key,status,mime_type').eq('submission_id', submissionId).maybeSingle();
  if (error || !file || file.status !== 'uploaded' || file.mime_type !== 'video/mp4') throw Object.assign(new Error('Fichier vidéo en revue introuvable.'), { status: 404 });
  const url = await getSignedUrl(ctx.s3, new GetObjectCommand({ Bucket: ctx.bucket, Key: file.object_key, ResponseContentType: 'video/mp4', ResponseContentDisposition: 'inline' }), { expiresIn: 900 });
  return json({ url, expiresIn: 900 });
}
async function read(request: Request, body: JsonObject) {
  const ctx = await identity(request);
  const videoId = typeof body.videoId === 'string' ? body.videoId : '';
  if (!/^[0-9a-f-]{36}$/i.test(videoId)) throw new Error('Vidéo invalide.');
  const { data: video, error: videoError } = await ctx.admin.from('learning_videos').select('id,status,provider,author_user_id').eq('id', videoId).maybeSingle();
  if (videoError || !video || video.provider !== 'r2' || !['published','approved'].includes(video.status)) throw Object.assign(new Error('Vidéo non disponible.'), { status: 404 });
  const { data: roleRows, error: roleError } = await ctx.admin.from('user_roles').select('role').eq('user_id', ctx.userId);
  if (roleError) throw new Error('Impossible de vérifier les droits de lecture.');
  const roles = new Set((roleRows ?? []).map((row) => row.role));
  let allowed = roles.has('admin');
  if (roles.has('student')) {
    const { data: readable, error } = await ctx.userClient.rpc('phase3_video_readable', { p_id: videoId });
    if (error) throw new Error('Impossible de vérifier la classe de l’élève.');
    allowed = allowed || readable === true;
  }
  if (roles.has('teacher') && video.author_user_id === ctx.userId) {
    const { data: profile } = await ctx.admin.from('teacher_profiles').select('is_active').eq('user_id', ctx.userId).maybeSingle();
    allowed = allowed || profile?.is_active === true;
  }
  if (!allowed) throw Object.assign(new Error('Accès refusé à cette vidéo.'), { status: 403 });
  const { data: file, error: fileError } = await ctx.admin.from('learning_video_files').select('object_key,status').eq('video_id', videoId).maybeSingle();
  if (fileError || !file || file.status !== 'approved') throw Object.assign(new Error('Fichier vidéo indisponible.'), { status: 404 });
  const url = await getSignedUrl(ctx.s3, new GetObjectCommand({ Bucket: ctx.bucket, Key: file.object_key, ResponseContentType: 'video/mp4', ResponseContentDisposition: 'inline' }), { expiresIn: 900 });
  return json({ url, expiresIn: 900 });
}

export default async function handler(request: Request): Promise<Response> {
  const allowedOrigin = configuredOrigin(request);
  const origin = request.headers.get('origin');
  const corsHeaders: Record<string, string> = origin && allowedOrigin ? {
    'access-control-allow-origin': allowedOrigin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-max-age': '600',
    vary: 'Origin',
  } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return fail('Méthode non autorisée.', 405);
  if (origin && !allowedOrigin && new URL(request.url).origin !== origin) return fail('Origine non autorisée.', 403);
  try {
    const body = await bodyOf(request);
    const action = body.action;
    const response = action === 'begin' ? await begin(request, body)
      : action === 'resume' ? await resume(request, body)
      : action === 'signPart' ? await signPart(request, body)
      : action === 'complete' ? await complete(request, body)
      : action === 'abort' ? await abort(request, body)
      : action === 'delete' ? await deleteDraftVideo(request, body)
      : action === 'storageMetrics' ? await storageMetrics(request)
      : action === 'cleanupExpired' ? await cleanupExpired(request, body)
      : action === 'cleanupOrphanObjects' ? await cleanupOrphanObjects(request, body)
      : action === 'review' ? await review(request, body)
      : action === 'read' ? await read(request, body)
      : fail('Opération inconnue.', 404);
    return new Response(response.body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...corsHeaders } });
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error('Erreur serveur inconnue.');
    const explicitStatus = typeof cause === 'object' && cause !== null && 'status' in cause ? Number((cause as { status: unknown }).status) : 0;
    const status = explicitStatus || (cause instanceof SyntaxError ? 400 : 500);
    const message = status >= 500 ? 'Une erreur serveur empêche de terminer cette opération.' : error.message;
    return new Response(JSON.stringify({ error: message }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private', 'x-content-type-options': 'nosniff', ...corsHeaders } });
  }
}
