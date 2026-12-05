import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('supabase/migrations/20261204160500_phase4_assessments_eduai.sql', 'utf8');
const edgeFunction = readFileSync('supabase/functions/eduai-chat/index.ts', 'utf8');

describe('contrats statiques Phase 4 (tests locaux, sans Supabase)', () => {
  it('active RLS sur toutes les nouvelles tables privées et n’effectue aucune opération destructive', () => {
    const tables = [...migration.matchAll(/create\s+table\s+public\.([a-z_]+)/gi)].map((match) => match[1]);
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) expect(migration).toMatch(new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, 'i'));
    expect(migration).not.toMatch(/\bdrop\s+table\b|\btruncate(?:\s+table)?\b|disable\s+row\s+level\s+security/i);
  });

  it('interdit de publier en insertion directe et réserve les transitions de statut à la RPC admin', () => {
    expect(migration).toMatch(/grant\s+insert\s*\([^)]+created_by\s*\)\s+on\s+public\.assessments\s+to\s+authenticated/i);
    expect(migration).not.toMatch(/grant\s+select\s*,\s*insert\s+on\s+public\.assessments/i);
    expect(migration).not.toMatch(/grant\s+insert\s*\([^)]*\bstatus\b[^)]*\)\s+on\s+public\.assessments/i);
    expect(migration).not.toMatch(/grant\s+update\s*\([^)]*\b(?:status|published_at)\b[^)]*\)\s+on\s+public\.assessments/i);
    expect(migration).toMatch(/phase4_admin_set_assessment_status[\s\S]*?phase4_validate_assessment_for_publish[\s\S]*?status\s*=\s*'published'/i);
  });

  it('isole les corrigés et réponses au moyen de RLS et de la RPC de tentative', () => {
    expect(migration).toMatch(/create\s+policy\s+assessment_answer_keys_admin_manage[\s\S]*?phase3_user_has_role\('admin'::public\.app_role\)/i);
    expect(migration).toMatch(/create\s+policy\s+assessment_answers_admin_read[\s\S]*?phase3_user_has_role\('admin'::public\.app_role\)/i);
    const getter = migration.match(/create\s+or\s+replace\s+function\s+public\.phase4_get_attempt[\s\S]*?\$f\$;/i)?.[0] ?? '';
    expect(getter).toContain('assessment_items');
    expect(getter).not.toContain('assessment_answer_keys');
    expect(getter).toMatch(/student_user_id\s*=\s*auth\.uid\(\)\s+or\s+can_admin/i);
  });

  it('valide les réponses côté serveur et empêche les modifications de contenu après publication ou tentative', () => {
    expect(migration).toMatch(/phase4_guard_published_assessment[\s\S]*?published_assessment_is_immutable/i);
    expect(migration).toMatch(/phase4_guard_assessment_child_write[\s\S]*?assessment_content_locked[\s\S]*?assessment_has_attempts/i);
    expect(migration).toMatch(/jsonb_typeof\(p_response->'option_ids'\)\s+is\s+distinct\s+from\s+'array'/i);
    expect(migration).toMatch(/jsonb_typeof\(p_response->'text'\)\s+is\s+distinct\s+from\s+'string'/i);
    expect(migration).toMatch(/invalid_assessment_answer_key/i);
  });

  it('limite EduAI côté serveur, ne conserve pas le contenu et répond au preflight sans corps HTTP 204', () => {
    expect(migration).toMatch(/phase4_eduai_consume_quota[\s\S]*?recent_count\s*>=\s*10[\s\S]*?daily_count\s*>=\s*50/i);
    expect(migration).toMatch(/eduai_usage_events[\s\S]*?revoke\s+all[\s\S]*?from\s+public,\s*anon,\s*authenticated/i);
    expect(edgeFunction).toMatch(/status\s*===\s*204\s*\?\s*null\s*:/);
    expect(edgeFunction).toMatch(/origin\s*&&\s*!allowedOrigins\.includes\(origin\)[\s\S]*?origin_not_allowed/);
    expect(edgeFunction).toContain('phase4_eduai_consume_quota');
  });
});
