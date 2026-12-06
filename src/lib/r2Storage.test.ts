import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/20261206160000_r2_learning_video_storage.sql', 'utf8');
const api = readFileSync('api/learning-media.ts', 'utf8');
const teacherPage = readFileSync('src/features/teachers/TeacherLearningSubmissions.tsx', 'utf8');
const multipart = readFileSync('src/features/teachers/r2MultipartUpload.ts', 'utf8');
const learnerPage = readFileSync('src/features/learning/R2VideoPlayer.tsx', 'utf8');
const adminPage = readFileSync('src/features/administration/AdminPortal.tsx', 'utf8');

describe('R2 media boundary (static contract)', () => {
  it('adds private metadata tables and preserves existing objects and URLs', () => {
    expect(migration).toMatch(/create table public\.learning_video_files/i);
    expect(migration).toMatch(/create table public\.learning_video_upload_sessions/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/revoke all on public\.learning_video_files, public\.learning_video_upload_sessions from anon, authenticated/i);
    expect(migration).toMatch(/provider in \('youtube','vimeo','r2'\)/i);
    expect(migration).not.toMatch(/\bdrop\s+table\b/i);
    expect(migration).not.toMatch(/delete\s+from\s+storage\.objects/i);
  });

  it('validates bearer identity, active teacher ownership, role-gated review and student class access', () => {
    expect(api).toMatch(/auth\.getUser\(token\)/);
    expect(api).toMatch(/teacher_profiles[\s\S]{0,120}is_active/);
    expect(api).toMatch(/teacher_user_id/);
    expect(api).toMatch(/action === 'review'[\s\S]{0,300}review\(request, body\)/);
    expect(api).toMatch(/eq\('role', 'admin'\)/);
    expect(api).toMatch(/rpc\('phase3_video_readable'/);
    expect(api).toMatch(/expiresIn: 900/);
  });

  it('uses multipart presigned parts and validates completed MP4 metadata and signature', () => {
    expect(api).toMatch(/CreateMultipartUploadCommand/);
    expect(api).toMatch(/UploadPartCommand/);
    expect(api).toMatch(/CompleteMultipartUploadCommand/);
    expect(api).toMatch(/AbortMultipartUploadCommand/);
    expect(api).toMatch(/ContentLength !== videoFile\.file_size/);
    expect(api).toMatch(/toString\('ascii'\) !== 'ftyp'/);
    expect(api).toMatch(/MAX_BYTES = 2 \* 1024 \* 1024 \* 1024/);
    expect(multipart).toMatch(/xhr\.upload\.onprogress/);
    expect(multipart).toMatch(/PartNumber: partNumber, ETag: etag/);
    expect(api).toMatch(/item\.ETag/);
    expect(multipart).toMatch(/action: 'abort'/);
    expect(teacherPage).toMatch(/Annuler l’upload/);
  });

  it('routes student playback through the temporary signed URL and keeps admin review private', () => {
    expect(learnerPage).toMatch(/action: 'read'/);
    expect(adminPage).toMatch(/action: 'review'/);
    expect(adminPage).toMatch(/Prévisualiser · lien privé 15 min/);
    expect(learnerPage).toMatch(/resumeAtSeconds/);
  });
});
