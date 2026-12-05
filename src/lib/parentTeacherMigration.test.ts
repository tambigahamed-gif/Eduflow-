import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/20261205210000_parent_teacher_applications.sql', 'utf8');
const phase1 = readFileSync('supabase/migrations/20261113200000_phase1_foundation.sql', 'utf8');
const auth = readFileSync('src/features/auth/AuthPages.tsx', 'utf8');
const parent = readFileSync('src/features/parents/ParentPortal.tsx', 'utf8');
const candidate = readFileSync('src/features/access/RoleApplicationPage.tsx', 'utf8');
const admin = readFileSync('src/features/administration/AdminPortal.tsx', 'utf8');

describe('contrats statiques des parcours parent/enseignant (pas un test live Supabase)', () => {
  it('garde le signup public sur les seuls rôles Élève ou Parent et n’utilise pas le profil scolaire parent', () => {
    const trigger = migration.match(/create or replace function public\.handle_new_user[\s\S]*?\$function\$;/i)?.[0];
    expect(trigger).toBeDefined();
    expect(trigger).toMatch(/requested_public_role'\s*=\s*'parent'[\s\S]*?else\s*'student'::public\.app_role/i);
    expect(trigger).not.toMatch(/raw_user_meta_data\s*->>\s*'requested_public_role'\s*=\s*'(teacher|admin)'/i);
    expect(migration).toMatch(/if\s+public_role\s*=\s*'parent'::public\.app_role[\s\S]*?insert\s+into\s+public\.parent_profiles/i);
    expect(auth).toMatch(/requested_public_role:\s*accountType/);
    expect(auth).toMatch(/accountType\s*===\s*'parent'\s*\?\s*'\/parent\/dashboard'\s*:\s*'\/onboarding'/);
    expect(phase1).toMatch(/insert into public\.user_roles\s*\(user_id, role\)[\s\S]*?'student'::public\.app_role/);
    expect(auth).toMatch(/value="student">Élève/);
    expect(auth).toMatch(/value="parent">Parent/);
  });

  it('préserve la liaison existante et affiche l’état initial parent sans inventer de données', () => {
    expect(parent).toMatch(/phase2_request_parent_link/);
    expect(parent).toMatch(/phase2_decide_parent_link/);
    expect(parent).toMatch(/phase2_revoke_parent_link/);
    expect(parent).toContain('Bienvenue sur Eduschole. Pour accéder aux informations scolaires de votre enfant, vous devez d\'abord associer son compte avec son autorisation.');
    expect(parent).toContain('Ajouter un enfant');
    expect(parent).toMatch(/Demandes en attente/);
    expect(parent).toMatch(/Historique des liaisons/);
    expect(parent).toMatch(/parent_student_links[\s\S]*?status', 'active'/);
  });

  it('crée un historique candidat et un bucket privé isolé, avec limites MIME et taille', () => {
    expect(migration).toMatch(/create table public\.teacher_application_reviews[\s\S]*?enable row level security/i);
    expect(migration).toMatch(/create table public\.teacher_application_documents[\s\S]*?foreign key \(application_id, user_id\)[\s\S]*?references public\.role_applications\(id, user_id\)/i);
    expect(migration).toMatch(/values\s*\('eduschole-teacher-applications',[^;]*?false,\s*15728640/i);
    expect(migration).toMatch(/array\['application\/pdf', 'image\/jpeg', 'image\/png'\]/i);
    expect(migration).toMatch(/teacher_application_documents_owner_admin_read[\s\S]*?public\.phase2_user_has_role\('admin'::public\.app_role\)/i);
    expect(migration).toMatch(/eduschole_teacher_applications_insert[\s\S]*?storage\.foldername\(name\)\)\[1\][\s\S]*?a\.user_id\s*=\s*\(select auth\.uid\(\)\)/i);
    expect(candidate).toMatch(/phase5_save_teacher_application/);
    expect(candidate).toMatch(/storage\.from\(bucket\)\.upload/);
    expect(candidate).toMatch(/teacher_application_documents/);
    expect(candidate).toMatch(/createSignedUrl/);
  });

  it('limite les transitions et l’activation enseignant à la RPC admin, avec motif et notification', () => {
    const review = migration.match(/create or replace function public\.phase5_review_teacher_application[\s\S]*?\$function\$;/i)?.[0];
    expect(review).toBeDefined();
    expect(review).toMatch(/phase2_user_has_role\('admin'::public\.app_role\)/i);
    expect(review).toMatch(/p_status\s*=\s*'approved'[\s\S]*?insert into public\.user_roles[\s\S]*?insert into public\.teacher_profiles/i);
    expect(review).toMatch(/review_note_required/);
    expect(review).toMatch(/teacher_application_reviews/);
    expect(review).toMatch(/admin_audit_logs/);
    expect(review).toMatch(/phase2_add_notification/);
    expect(migration).toMatch(/create or replace function public\.phase2_review_role_application[\s\S]*?phase5_review_teacher_application/i);
    expect(candidate).toMatch(/Informations complémentaires demandées/);
    expect(candidate).toMatch(/En cours d’examen/);
    expect(admin).toMatch(/phase5_review_teacher_application/);
    expect(admin).toMatch(/Demander des compléments/);
    expect(admin).toMatch(/Accepter et activer/);
    expect(admin).toMatch(/Refuser avec motif/);
  });

  it('reste strictement additive et active RLS sur toutes les nouvelles tables', () => {
    const tables = [...migration.matchAll(/create\s+table\s+public\.([a-z_]+)/gi)].map((match) => match[1]);
    expect(tables).toEqual(expect.arrayContaining(['teacher_application_reviews', 'teacher_application_documents']));
    for (const table of tables) expect(migration).toMatch(new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, 'i'));
    expect(migration).not.toMatch(/\bdrop\s+(table|type|policy|function)\b/i);
    expect(migration).not.toMatch(/disable\s+row\s+level\s+security/i);
  });
});
