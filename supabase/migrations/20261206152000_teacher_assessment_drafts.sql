-- Teacher-authored assessments reuse the Phase 4 schema; teachers never publish or read answer keys.
create policy assessments_teacher_own_read on public.assessments for select to authenticated
  using (created_by = auth.uid() and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active));
create policy assessments_teacher_draft_insert on public.assessments for insert to authenticated
  with check (created_by = auth.uid() and status = 'draft'
    and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active));
create policy assessments_teacher_draft_update on public.assessments for update to authenticated
  using (created_by = auth.uid() and status = 'draft' and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active))
  with check (created_by = auth.uid() and status = 'draft' and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active));

create policy assessment_items_teacher_own_read on public.assessment_items for select to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.created_by = auth.uid()
    and a.status in ('draft', 'published') and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));
create policy assessment_items_teacher_draft_insert on public.assessment_items for insert to authenticated
  with check (exists (select 1 from public.assessments a where a.id = assessment_id and a.created_by = auth.uid() and a.status = 'draft'
    and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));
create policy assessment_items_teacher_draft_update on public.assessment_items for update to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.created_by = auth.uid() and a.status = 'draft'
    and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)))
  with check (exists (select 1 from public.assessments a where a.id = assessment_id and a.created_by = auth.uid() and a.status = 'draft'
    and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));
create policy assessment_items_teacher_draft_delete on public.assessment_items for delete to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.created_by = auth.uid() and a.status = 'draft'
    and public.phase3_user_has_role('teacher'::public.app_role)
    and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));

-- No teacher/learner SELECT policy here: answer keys remain readable only through existing admin policy.
create policy assessment_answer_keys_teacher_draft_insert on public.assessment_answer_keys for insert to authenticated
  with check (exists (select 1 from public.assessment_items i join public.assessments a on a.id = i.assessment_id
    where i.id = item_id and a.created_by = auth.uid() and a.status = 'draft'
      and public.phase3_user_has_role('teacher'::public.app_role)
      and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));
create policy assessment_answer_keys_teacher_draft_update on public.assessment_answer_keys for update to authenticated
  using (exists (select 1 from public.assessment_items i join public.assessments a on a.id = i.assessment_id
    where i.id = item_id and a.created_by = auth.uid() and a.status = 'draft'
      and public.phase3_user_has_role('teacher'::public.app_role)
      and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)))
  with check (exists (select 1 from public.assessment_items i join public.assessments a on a.id = i.assessment_id
    where i.id = item_id and a.created_by = auth.uid() and a.status = 'draft'
      and public.phase3_user_has_role('teacher'::public.app_role)
      and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));
create policy assessment_answer_keys_teacher_draft_delete on public.assessment_answer_keys for delete to authenticated
  using (exists (select 1 from public.assessment_items i join public.assessments a on a.id = i.assessment_id
    where i.id = item_id and a.created_by = auth.uid() and a.status = 'draft'
      and public.phase3_user_has_role('teacher'::public.app_role)
      and exists (select 1 from public.teacher_profiles tp where tp.user_id = auth.uid() and tp.is_active)));
