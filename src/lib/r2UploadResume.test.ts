import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const api = readFileSync('api/learning-media.ts', 'utf8');
const client = readFileSync('src/features/teachers/r2MultipartUpload.ts', 'utf8');
const migration = readFileSync('supabase/migrations/20261214100000_r2_upload_resume.sql', 'utf8');
const teacherUi = readFileSync('src/features/teachers/TeacherLearningSubmissions.tsx', 'utf8');
const adminUi = readFileSync('src/features/administration/AdminPortal.tsx', 'utf8');

describe('R2 multipart resume contract', () => {
  it('stores validated last-modified metadata additively and rejects mismatches', () => {
    expect(migration).toMatch(/add column file_last_modified bigint/i);
    expect(migration).toMatch(/file_last_modified is null or file_last_modified >= 0/i);
    expect(migration).toMatch(/add column object_key text/i);
    expect(api).toMatch(/file_last_modified: fileLastModified/);
    expect(api).toMatch(/multipart_upload_id: started\.UploadId, object_key: objectKey/);
    expect(api).toMatch(/file\.file_last_modified === null[\s\S]{0,100}fileLastModified/);
    expect(api).toMatch(/return fail\([\s\S]{0,120}, 409\)/);
  });

  it('lists R2 parts only after owner/draft checks and does not return R2 upload credentials', () => {
    expect(api).toMatch(/async function resume[\s\S]*?teacherSubmission\(ctx, body\.submissionId\)/);
    expect(api).toMatch(/ListPartsCommand\(\{ Bucket: ctx\.bucket, Key: session\.object_key \?\? file\.object_key/);
    expect(api).toMatch(/parts: \(listed\.Parts \?\? \[\]\)\.map/);
    expect(api).not.toMatch(/multipart_upload_id:\s*session\.multipart_upload_id/);
    expect(api).toMatch(/\.gt\('expires_at', new Date\(\)\.toISOString\(\)\)/);
  });

  it('resumes first, seeds progress from stored parts, skips them and aborts only explicit cancellation', () => {
    expect(client).toMatch(/action: 'resume'/);
    expect(client).toMatch(/if \(!resumed\.exists && resumed\.completed\)/);
    expect(client).toMatch(/filter\(\(partNumber\) => !completed\.has\(partNumber\)\)/);
    expect(client).toMatch(/loadedByPart\.set\(part\.PartNumber, part\.Size\)/);
    expect(client).toMatch(/if \(signal\.aborted\)[\s\S]*action: 'abort'/);
  });

  it('persists only user-scoped draft metadata and restores the draft without storing file bytes', () => {
    expect(teacherUi).toMatch(/eduschole:r2-upload:\$\{userId\}/);
    expect(teacherUi).toMatch(/localStorage\.setItem\(resumeKey\(user\.id\), JSON\.stringify\(\{[^}]*systemId, classId, subjectId, seriesId, chapterId[^}]*fileName: videoFile\.name \}\)\)/);
    expect(teacherUi).toMatch(/localStorage\.getItem\(resumeKey\(user\.id\)\)/);
    expect(teacherUi).toMatch(/localStorage\.removeItem\(resumeKey\(user\.id\)\)/);
    expect(teacherUi).toMatch(/sélectionne le même fichier/i);
  });

  it('keeps R2 storage metrics metadata-only and protects previewed cleanup behind admin auth and exact confirmation', () => {
    const cleanup = api.match(/async function cleanupExpired[\s\S]*?(?=async function scanOrphanObjects)/)?.[0] ?? '';
    const orphanCleanup = api.match(/async function scanOrphanObjects[\s\S]*?(?=async function review)/)?.[0] ?? '';
    expect(api).toMatch(/async function storageMetrics[\s\S]*await requireAdmin\(ctx\)/);
    expect(api).toMatch(/completed: true, fileId: completed\.id/);
    expect(api).toMatch(/physicalBucketMeasured: false/);
    expect(api).toMatch(/async function cleanupExpired[\s\S]*await requireAdmin\(ctx\)/);
    expect(api).toMatch(/confirmation !== 'NETTOYER_LES_SESSIONS_EXPIREES'[\s\S]*dryRun: true/);
    expect(cleanup).toMatch(/abortMultipart\(ctx, session\.object_key, session\.multipart_upload_id\)/);
    expect(cleanup).not.toMatch(/DeleteObjectCommand/);
    expect(orphanCleanup).toMatch(/Prefix: 'videos\/'/);
    expect(orphanCleanup).toMatch(/7 \* 24 \* 60 \* 60 \* 1000/);
    expect(orphanCleanup).toMatch(/scan\.listingTruncated \|\| scan\.referencesTruncated/);
    expect(orphanCleanup).toMatch(/SUPPRIMER_LES_OBJETS_VIDEO_ORPHELINS/);
    expect(orphanCleanup).toMatch(/deleted >= 100/);
    expect(adminUi).toMatch(/NETTOYER_LES_SESSIONS_EXPIREES/);
    expect(adminUi).toMatch(/SUPPRIMER_LES_OBJETS_VIDEO_ORPHELINS/);
    expect(adminUi).toMatch(/Simuler l’inventaire R2/);
    expect(adminUi).toMatch(/pas une mesure du bucket R2/);
  });
});
