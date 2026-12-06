import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/20261206152000_teacher_assessment_drafts.sql', 'utf8');
const base = readFileSync('supabase/migrations/20261204160500_phase4_assessments_eduai.sql', 'utf8');
const page = readFileSync('src/features/assessments/TeacherAssessments.tsx', 'utf8');

describe('contrats statiques des brouillons d’évaluations enseignants', () => {
  it('limite le CRUD assessment au propriétaire enseignant actif et au draft', () => {
    expect(migration).toMatch(/assessments_teacher_own_read[\s\S]*?created_by\s*=\s*auth\.uid\(\)[\s\S]*?teacher_profiles tp[\s\S]*?tp\.is_active/i);
    expect(migration).toMatch(/assessments_teacher_draft_insert[\s\S]*?status\s*=\s*'draft'/i);
    expect(migration).toMatch(/assessments_teacher_draft_update[\s\S]*?status\s*=\s*'draft'[\s\S]*?with check[\s\S]*?status\s*=\s*'draft'/i);
    expect(migration).not.toMatch(/grant\s+(?:select\s*,\s*)?insert\s+on\s+public\.assessments/i);
    expect(migration).not.toMatch(/grant\s+update\s*\([^)]*\b(?:status|published_at)\b/i);
  });
  it('permet les questions et écritures de corrigé seulement pour un item de son draft', () => {
    expect(migration).toMatch(/assessment_items_teacher_draft_insert[\s\S]*?a\.created_by\s*=\s*auth\.uid\(\)[\s\S]*?a\.status\s*=\s*'draft'/i);
    expect(migration).toMatch(/assessment_items_teacher_draft_delete[\s\S]*?a\.status\s*=\s*'draft'/i);
    expect(migration).toMatch(/assessment_answer_keys_teacher_draft_insert[\s\S]*?a\.created_by\s*=\s*auth\.uid\(\)[\s\S]*?a\.status\s*=\s*'draft'/i);
    expect(migration).not.toMatch(/create\s+policy\s+assessment_answer_keys_teacher[^;]+for\s+select/i);
    expect(base).toMatch(/create policy assessment_answer_keys_admin_manage[\s\S]*?phase3_user_has_role\('admin'::public\.app_role\)/i);
  });
  it('ne présente aucune lecture/correction des réponses ni capacité de publication côté enseignant', () => {
    expect(page).toMatch(/teacher\/assessments|Mes contenus/);
    expect(page).not.toMatch(/phase4_admin_set_assessment_status|assessment_answer_keys'\)\.select|assessment_attempts/);
    expect(page).toMatch(/row\.status\s*===\s*'draft'/);
  });
});
