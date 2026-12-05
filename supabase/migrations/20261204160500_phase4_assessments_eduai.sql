-- eduschole Phase 4 (local delivery): assessments, server-side grading and EduAI quota.
-- Additive only. Do not apply until Phase 1–3 migration history has been verified on the target project.

create type public.assessment_kind as enum ('exercise', 'exam');
create type public.assessment_status as enum ('draft', 'published', 'archived');
create type public.assessment_item_type as enum ('single_choice', 'multiple_choice', 'short_text');
create type public.assessment_attempt_status as enum ('in_progress', 'pending_review', 'graded');

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  education_system_id uuid not null references public.education_systems(id) on delete restrict,
  class_id uuid not null,
  subject_id uuid not null,
  chapter_id uuid references public.school_chapters(id) on delete restrict,
  series_id uuid references public.school_series(id) on delete restrict,
  lesson_id uuid references public.learning_lessons(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 3000),
  kind public.assessment_kind not null,
  status public.assessment_status not null default 'draft',
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 240),
  max_attempts smallint not null default 1 check (max_attempts between 1 and 10),
  show_score boolean not null default true,
  show_feedback boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  foreign key (class_id, subject_id) references public.school_class_subjects(class_id, subject_id) on delete restrict
);

create table public.assessment_items (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete restrict,
  position integer not null check (position >= 0),
  prompt text not null check (char_length(prompt) between 1 and 4000),
  item_type public.assessment_item_type not null,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  points numeric(8,2) not null check (points > 0 and points <= 1000),
  created_at timestamptz not null default now(),
  unique (assessment_id, position)
);

-- Private answer keys: never selected by the student-facing assessment RPC.
create table public.assessment_answer_keys (
  item_id uuid primary key references public.assessment_items(id) on delete cascade,
  correct_option_ids text[] not null default '{}',
  accepted_texts text[] not null default '{}',
  check (cardinality(correct_option_ids) <= 20 and cardinality(accepted_texts) <= 20),
  check (array_position(accepted_texts, null) is null)
);

create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete restrict,
  student_user_id uuid not null references auth.users(id) on delete cascade,
  attempt_number smallint not null check (attempt_number between 1 and 10),
  status public.assessment_attempt_status not null default 'in_progress',
  started_at timestamptz not null default clock_timestamp(),
  submitted_at timestamptz,
  score numeric(8,2),
  score_max numeric(8,2),
  manual_review_count integer not null default 0 check (manual_review_count >= 0),
  unique (assessment_id, student_user_id, attempt_number),
  check ((score is null and score_max is null) or (score >= 0 and score_max > 0 and score <= score_max)),
  check ((status = 'in_progress' and submitted_at is null) or (status <> 'in_progress' and submitted_at is not null))
);

create table public.assessment_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.assessment_attempts(id) on delete restrict,
  item_id uuid not null references public.assessment_items(id) on delete restrict,
  response jsonb not null check (jsonb_typeof(response) = 'object'),
  points_awarded numeric(8,2) not null default 0 check (points_awarded >= 0),
  is_correct boolean,
  reviewer_feedback text check (reviewer_feedback is null or char_length(reviewer_feedback) <= 2000),
  answered_at timestamptz not null default clock_timestamp(),
  graded_at timestamptz,
  unique (attempt_id, item_id)
);

create index assessments_catalog_idx on public.assessments (education_system_id, class_id, subject_id, status, kind);
create index assessment_items_order_idx on public.assessment_items (assessment_id, position);
create index assessment_attempts_student_idx on public.assessment_attempts (student_user_id, assessment_id, started_at desc);
create index assessment_attempts_review_idx on public.assessment_attempts (status, submitted_at) where status = 'pending_review';
create index assessment_answers_attempt_idx on public.assessment_answers (attempt_id, item_id);
create unique index learning_activity_phase3_lesson_source_uidx
  on public.learning_activity (activity_type, source_id)
  where activity_type = 'chapter_completed' and source_id like 'phase3:lesson:%';
create unique index learning_activity_phase4_attempt_source_uidx
  on public.learning_activity (activity_type, source_id)
  where source_id like 'phase4:attempt:%';

alter table public.assessments enable row level security;
alter table public.assessment_items enable row level security;
alter table public.assessment_answer_keys enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_answers enable row level security;

revoke all on public.assessments, public.assessment_items, public.assessment_answer_keys,
  public.assessment_attempts, public.assessment_answers from anon, authenticated;
grant select on public.assessments to authenticated;
grant insert (education_system_id, class_id, subject_id, chapter_id, series_id, lesson_id, title, description, kind,
  duration_minutes, max_attempts, created_by) on public.assessments to authenticated;
grant update (education_system_id, class_id, subject_id, chapter_id, series_id, lesson_id, title, description, kind, duration_minutes, max_attempts, show_score, show_feedback, updated_at) on public.assessments to authenticated;
grant select, insert, update, delete on public.assessment_items to authenticated;
grant select, insert, update, delete on public.assessment_answer_keys to authenticated;
grant select on public.assessment_attempts, public.assessment_answers to authenticated;

create policy assessments_student_published on public.assessments for select to authenticated
  using (status = 'published' and public.phase3_student_matches(education_system_id, class_id, series_id));
create policy assessments_admin_manage on public.assessments for all to authenticated
  using (public.phase3_user_has_role('admin'::public.app_role))
  with check (public.phase3_user_has_role('admin'::public.app_role));
create policy assessment_items_student_published on public.assessment_items for select to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.status = 'published'
    and public.phase3_student_matches(a.education_system_id, a.class_id, a.series_id)));
create policy assessment_items_admin_manage on public.assessment_items for all to authenticated
  using (public.phase3_user_has_role('admin'::public.app_role))
  with check (public.phase3_user_has_role('admin'::public.app_role));
create policy assessment_answer_keys_admin_manage on public.assessment_answer_keys for all to authenticated
  using (public.phase3_user_has_role('admin'::public.app_role))
  with check (public.phase3_user_has_role('admin'::public.app_role));
create policy assessment_attempts_admin_read on public.assessment_attempts for select to authenticated
  using (public.phase3_user_has_role('admin'::public.app_role));
create policy assessment_attempts_linked_parent_read on public.assessment_attempts for select to authenticated
  using (public.phase2_parent_can_read_student(student_user_id));
create policy assessment_answers_admin_read on public.assessment_answers for select to authenticated
  using (public.phase3_user_has_role('admin'::public.app_role));

create or replace function public.phase4_validate_assessment_scope()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if not exists (
    select 1 from public.school_classes c
    join public.school_levels l on l.id = c.school_level_id
    join public.school_subjects s on s.id = new.subject_id
    where c.id = new.class_id and l.education_system_id = new.education_system_id
      and s.education_system_id = new.education_system_id
  ) then raise exception 'assessment_scope_mismatch'; end if;
  if new.series_id is not null and not exists (
    select 1 from public.school_series s join public.school_class_series cs on cs.series_id = s.id
    where s.id = new.series_id and s.education_system_id = new.education_system_id and cs.class_id = new.class_id
  ) then raise exception 'assessment_series_mismatch'; end if;
  if new.chapter_id is not null and not exists (
    select 1 from public.school_chapters h where h.id = new.chapter_id and h.class_id = new.class_id and h.subject_id = new.subject_id
  ) then raise exception 'assessment_chapter_mismatch'; end if;
  if new.lesson_id is not null and not exists (
    select 1 from public.learning_lessons l join public.learning_courses c on c.id = l.course_id
    where l.id = new.lesson_id and c.education_system_id = new.education_system_id
      and c.class_id = new.class_id and c.subject_id = new.subject_id
      and (c.series_id is null or c.series_id = new.series_id)
      and (new.chapter_id is null or l.chapter_id = new.chapter_id)
  ) then raise exception 'assessment_lesson_mismatch'; end if;
  return new;
end $f$;
create trigger phase4_assessment_scope before insert or update on public.assessments
  for each row execute function public.phase4_validate_assessment_scope();

create or replace function public.phase4_guard_published_assessment()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if old.status <> 'draft' and (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
    raise exception 'published_assessment_is_immutable';
  end if;
  if old.status <> 'draft' and new.status not in (old.status, 'archived'::public.assessment_status) then
    raise exception 'invalid_assessment_transition';
  end if;
  return new;
end $f$;
create trigger phase4_assessment_immutable before update on public.assessments
  for each row execute function public.phase4_guard_published_assessment();

create or replace function public.phase4_guard_assessment_child_write()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare parent_id uuid; parent_status public.assessment_status; has_attempts boolean;
begin
  if tg_table_name = 'assessment_items' then
    parent_id := case when tg_op = 'DELETE' then old.assessment_id else new.assessment_id end;
    if tg_op = 'UPDATE' and new.assessment_id is distinct from old.assessment_id then raise exception 'assessment_item_parent_immutable'; end if;
  else
    parent_id := case when tg_op = 'DELETE' then old.item_id else new.item_id end;
    if tg_op = 'UPDATE' and new.item_id is distinct from old.item_id then raise exception 'assessment_key_item_immutable'; end if;
  end if;
  select a.status into parent_status
    from public.assessments a
    left join public.assessment_items i on i.assessment_id = a.id
    where a.id = case when tg_table_name = 'assessment_items' then parent_id else i.assessment_id end
      and (tg_table_name = 'assessment_items' or i.id = parent_id);
  if not found or parent_status <> 'draft' then raise exception 'assessment_content_locked'; end if;
  select exists (select 1 from public.assessment_attempts at
    where at.assessment_id = case when tg_table_name = 'assessment_items' then parent_id else (select i.assessment_id from public.assessment_items i where i.id = parent_id) end)
    into has_attempts;
  if has_attempts then raise exception 'assessment_has_attempts'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $f$;
create trigger phase4_item_write_guard before insert or update or delete on public.assessment_items
  for each row execute function public.phase4_guard_assessment_child_write();
create trigger phase4_key_write_guard before insert or update or delete on public.assessment_answer_keys
  for each row execute function public.phase4_guard_assessment_child_write();

create or replace function public.phase4_validate_assessment_for_publish(p_assessment_id uuid)
returns void language plpgsql security definer set search_path = '' as $f$
declare item_count integer; total_points numeric;
begin
  select count(*), coalesce(sum(i.points), 0) into item_count, total_points
    from public.assessment_items i where i.assessment_id = p_assessment_id;
  if item_count < 1 or total_points <= 0 then raise exception 'assessment_requires_items'; end if;
  if exists (
    select 1 from public.assessment_items i
    where i.assessment_id = p_assessment_id and i.item_type in ('single_choice', 'multiple_choice')
      and (jsonb_array_length(i.options) < 2 or jsonb_array_length(i.options) > 10
        or exists (select 1 from jsonb_array_elements(i.options) o where jsonb_typeof(o->'id') is distinct from 'string'
          or jsonb_typeof(o->'text') is distinct from 'string' or char_length(btrim(coalesce(o->>'id', ''))) = 0
          or char_length(o->>'id') > 100 or char_length(btrim(coalesce(o->>'text', ''))) = 0 or char_length(o->>'text') > 500)
        or (select count(*) from (select o->>'id' as option_id from jsonb_array_elements(i.options) o group by o->>'id') ids) <> jsonb_array_length(i.options))
  ) then raise exception 'invalid_assessment_options'; end if;
  if exists (
    select 1 from public.assessment_items i left join public.assessment_answer_keys k on k.item_id = i.id
    where i.assessment_id = p_assessment_id and k.item_id is null
  ) then raise exception 'assessment_answer_key_missing'; end if;
  if exists (
    select 1 from public.assessment_items i join public.assessment_answer_keys k on k.item_id = i.id
    where i.assessment_id = p_assessment_id and (
      (i.item_type = 'single_choice' and cardinality(k.correct_option_ids) <> 1)
      or (i.item_type = 'multiple_choice' and cardinality(k.correct_option_ids) < 1)
      or (i.item_type = 'short_text' and cardinality(k.correct_option_ids) <> 0)
      or (i.item_type in ('single_choice', 'multiple_choice') and exists (
        select 1 from unnest(k.correct_option_ids) as answer(option_id)
        where not exists (select 1 from jsonb_array_elements(i.options) o where o->>'id' = answer.option_id)
      ))
    )
  ) then raise exception 'invalid_assessment_answer_key'; end if;
end $f$;
revoke all on function public.phase4_validate_assessment_for_publish(uuid) from public, anon, authenticated;

create or replace function public.phase4_admin_set_assessment_status(p_assessment_id uuid, p_publish boolean)
returns void language plpgsql security definer set search_path = '' as $f$
declare current_status public.assessment_status;
begin
  perform public.phase2_require_role('admin'::public.app_role);
  select a.status into current_status from public.assessments a where a.id = p_assessment_id for update;
  if not found then raise exception 'assessment_not_found'; end if;
  if p_publish then
    if current_status <> 'draft' then raise exception 'assessment_not_draft'; end if;
    perform public.phase4_validate_assessment_for_publish(p_assessment_id);
    update public.assessments set status = 'published', published_at = clock_timestamp(), updated_at = clock_timestamp() where id = p_assessment_id;
  else
    if current_status <> 'published' then raise exception 'assessment_not_published'; end if;
    update public.assessments set status = 'archived', updated_at = clock_timestamp() where id = p_assessment_id;
  end if;
  insert into public.admin_audit_logs(admin_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), case when p_publish then 'phase4_assessment_published' else 'phase4_assessment_archived' end,
    'assessments', p_assessment_id::text, jsonb_build_object('from', current_status, 'to', case when p_publish then 'published' else 'archived' end));
end $f$;

create or replace function public.phase4_start_attempt(p_assessment_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $f$
declare assessment_row public.assessments%rowtype; existing_id uuid; attempt_count integer; new_id uuid;
begin
  perform public.phase2_require_role('student'::public.app_role);
  select * into assessment_row from public.assessments where id = p_assessment_id for update;
  if not found or assessment_row.status <> 'published'
    or not public.phase3_student_matches(assessment_row.education_system_id, assessment_row.class_id, assessment_row.series_id) then
    raise exception 'assessment_not_available';
  end if;
  select id into existing_id from public.assessment_attempts
    where assessment_id = p_assessment_id and student_user_id = auth.uid() and status = 'in_progress'
    order by attempt_number desc limit 1;
  if existing_id is not null then return existing_id; end if;
  select count(*) into attempt_count from public.assessment_attempts
    where assessment_id = p_assessment_id and student_user_id = auth.uid();
  if attempt_count >= assessment_row.max_attempts then raise exception 'assessment_attempt_limit_reached'; end if;
  insert into public.assessment_attempts(assessment_id, student_user_id, attempt_number)
  values (p_assessment_id, auth.uid(), attempt_count + 1) returning id into new_id;
  return new_id;
end $f$;

create or replace function public.phase4_save_answer(p_attempt_id uuid, p_item_id uuid, p_response jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare attempt_row public.assessment_attempts%rowtype; assessment_row public.assessments%rowtype; item_row public.assessment_items%rowtype;
  option_count integer; response_count integer;
begin
  perform public.phase2_require_role('student'::public.app_role);
  select * into attempt_row from public.assessment_attempts where id = p_attempt_id and student_user_id = auth.uid() for update;
  if not found or attempt_row.status <> 'in_progress' then raise exception 'attempt_not_editable'; end if;
  select * into assessment_row from public.assessments where id = attempt_row.assessment_id;
  if assessment_row.duration_minutes is not null and clock_timestamp() >= attempt_row.started_at + make_interval(mins => assessment_row.duration_minutes) then
    raise exception 'attempt_time_expired';
  end if;
  if not public.phase3_student_matches(assessment_row.education_system_id, assessment_row.class_id, assessment_row.series_id) then
    raise exception 'assessment_not_eligible';
  end if;
  select * into item_row from public.assessment_items where id = p_item_id and assessment_id = attempt_row.assessment_id;
  if not found or p_response is null or jsonb_typeof(p_response) <> 'object' then raise exception 'invalid_answer'; end if;
  if item_row.item_type = 'single_choice' then
    if jsonb_typeof(p_response->'option_id') is distinct from 'string' or not exists (
      select 1 from jsonb_array_elements(item_row.options) o where o->>'id' = p_response->>'option_id'
    ) then raise exception 'invalid_answer'; end if;
  elsif item_row.item_type = 'multiple_choice' then
    if jsonb_typeof(p_response->'option_ids') is distinct from 'array' then raise exception 'invalid_answer'; end if;
    if jsonb_array_length(p_response->'option_ids') < 1 or jsonb_array_length(p_response->'option_ids') > 10 then
      raise exception 'invalid_answer';
    end if;
    select count(*), count(distinct value) into response_count, option_count
      from jsonb_array_elements_text(p_response->'option_ids') as answer(value);
    if response_count <> option_count or exists (
      select 1 from jsonb_array_elements_text(p_response->'option_ids') as answer(value)
      where not exists (select 1 from jsonb_array_elements(item_row.options) o where o->>'id' = answer.value)
    ) then raise exception 'invalid_answer'; end if;
  else
    if jsonb_typeof(p_response->'text') is distinct from 'string' or char_length(p_response->>'text') > 5000 then raise exception 'invalid_answer'; end if;
  end if;
  insert into public.assessment_answers(attempt_id, item_id, response, answered_at)
  values (p_attempt_id, p_item_id, p_response, clock_timestamp())
  on conflict (attempt_id, item_id) do update set response = excluded.response, answered_at = excluded.answered_at,
    points_awarded = 0, is_correct = null, reviewer_feedback = null, graded_at = null;
end $f$;

create or replace function public.phase4_record_attempt_result(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = '' as $f$
begin
  insert into public.learning_activity(student_user_id, activity_type, source_id, title, subject, score, score_max, occurred_at, details)
  select at.student_user_id,
    case when a.kind = 'exam' then 'exam_result'::public.learning_activity_type else 'exercise_result'::public.learning_activity_type end,
    'phase4:attempt:' || at.id::text, a.title, s.name, at.score, at.score_max, at.submitted_at,
    jsonb_build_object('attempt_id', at.id, 'attempt_number', at.attempt_number)
  from public.assessment_attempts at
  join public.assessments a on a.id = at.assessment_id
  join public.school_subjects s on s.id = a.subject_id
  where at.id = p_attempt_id and at.status = 'graded'
  on conflict do nothing;
end $f$;
revoke all on function public.phase4_record_attempt_result(uuid) from public, anon, authenticated;

create or replace function public.phase4_submit_attempt(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = '' as $f$
declare attempt_row public.assessment_attempts%rowtype; assessment_row public.assessments%rowtype; item_row record;
  response_value jsonb; key_row public.assessment_answer_keys%rowtype; response_ids text[]; correct_ids text[];
  correct_value boolean; awarded numeric(8,2); manual_count integer := 0; final_score numeric(8,2); max_score numeric(8,2);
begin
  perform public.phase2_require_role('student'::public.app_role);
  select * into attempt_row from public.assessment_attempts where id = p_attempt_id and student_user_id = auth.uid() for update;
  if not found then raise exception 'attempt_not_found'; end if;
  if attempt_row.status <> 'in_progress' then return; end if;
  select * into assessment_row from public.assessments where id = attempt_row.assessment_id;
  for item_row in select * from public.assessment_items where assessment_id = attempt_row.assessment_id order by position loop
    response_value := null;
    select response into response_value from public.assessment_answers where attempt_id = p_attempt_id and item_id = item_row.id;
    if not found then continue; end if;
    select * into key_row from public.assessment_answer_keys where item_id = item_row.id;
    correct_value := false; awarded := 0;
    if item_row.item_type = 'single_choice' then
      correct_value := response_value->>'option_id' = key_row.correct_option_ids[1];
    elsif item_row.item_type = 'multiple_choice' then
      select coalesce(array_agg(answer.value order by answer.value), array[]::text[]) into response_ids
        from jsonb_array_elements_text(response_value->'option_ids') as answer(value);
      select coalesce(array_agg(key.value order by key.value), array[]::text[]) into correct_ids
        from unnest(key_row.correct_option_ids) as key(value);
      correct_value := response_ids = correct_ids;
    elsif cardinality(key_row.accepted_texts) > 0 then
      correct_value := exists (select 1 from unnest(key_row.accepted_texts) as accepted(value)
        where lower(btrim(accepted.value)) = lower(btrim(response_value->>'text')));
    elsif char_length(btrim(coalesce(response_value->>'text', ''))) > 0 then
      manual_count := manual_count + 1;
      correct_value := null;
    end if;
    if correct_value then awarded := item_row.points; end if;
    update public.assessment_answers set points_awarded = awarded, is_correct = correct_value, graded_at = clock_timestamp()
      where attempt_id = p_attempt_id and item_id = item_row.id;
  end loop;
  select coalesce(sum(answer.points_awarded), 0), coalesce(sum(item.points), 0)
    into final_score, max_score
    from public.assessment_items item
    left join public.assessment_answers answer on answer.item_id = item.id and answer.attempt_id = p_attempt_id
    where item.assessment_id = attempt_row.assessment_id;
  update public.assessment_attempts set status = case when manual_count > 0 then 'pending_review'::public.assessment_attempt_status else 'graded'::public.assessment_attempt_status end,
    submitted_at = clock_timestamp(), score = final_score, score_max = max_score, manual_review_count = manual_count
    where id = p_attempt_id;
  if manual_count = 0 then perform public.phase4_record_attempt_result(p_attempt_id); end if;
end $f$;

create or replace function public.phase4_get_attempt(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare attempt_row public.assessment_attempts%rowtype; assessment_row public.assessments%rowtype; can_admin boolean; result jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  can_admin := public.phase3_user_has_role('admin'::public.app_role);
  select * into attempt_row from public.assessment_attempts where id = p_attempt_id
    and (student_user_id = auth.uid() or can_admin);
  if not found then raise exception 'attempt_not_found'; end if;
  if not can_admin then perform public.phase2_require_role('student'::public.app_role); end if;
  select * into assessment_row from public.assessments where id = attempt_row.assessment_id;
  select jsonb_build_object(
    'id', attempt_row.id, 'assessment_id', assessment_row.id, 'title', assessment_row.title,
    'description', assessment_row.description, 'kind', assessment_row.kind, 'status', attempt_row.status,
    'attempt_number', attempt_row.attempt_number, 'started_at', attempt_row.started_at,
    'submitted_at', attempt_row.submitted_at, 'duration_minutes', assessment_row.duration_minutes,
    'score', case when (can_admin or assessment_row.show_score) and attempt_row.status <> 'in_progress' then attempt_row.score else null end,
    'score_max', case when (can_admin or assessment_row.show_score) and attempt_row.status <> 'in_progress' then attempt_row.score_max else null end,
    'manual_review_count', attempt_row.manual_review_count,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'position', i.position, 'prompt', i.prompt,
        'item_type', i.item_type, 'options', i.options, 'points', i.points,
        'response', ans.response,
        'is_correct', case when (can_admin or assessment_row.show_feedback) and attempt_row.status <> 'in_progress' then ans.is_correct else null end,
        'points_awarded', case when can_admin or (assessment_row.show_feedback and attempt_row.status <> 'in_progress') then ans.points_awarded else null end,
        'reviewer_feedback', case when can_admin or (assessment_row.show_feedback and attempt_row.status <> 'in_progress') then ans.reviewer_feedback else null end)
        order by i.position)
      from public.assessment_items i left join public.assessment_answers ans on ans.item_id = i.id and ans.attempt_id = attempt_row.id
      where i.assessment_id = assessment_row.id
    ), '[]'::jsonb)
  ) into result;
  return result;
end $f$;

create or replace function public.phase4_admin_grade_short_answer(p_attempt_id uuid, p_item_id uuid, p_points numeric, p_feedback text default null)
returns void language plpgsql security definer set search_path = '' as $f$
declare attempt_row public.assessment_attempts%rowtype; item_row public.assessment_items%rowtype; pending_count integer;
begin
  perform public.phase2_require_role('admin'::public.app_role);
  if p_feedback is not null and char_length(p_feedback) > 2000 then raise exception 'feedback_too_long'; end if;
  select * into attempt_row from public.assessment_attempts where id = p_attempt_id for update;
  if not found or attempt_row.status <> 'pending_review' then raise exception 'attempt_not_pending_review'; end if;
  select i.* into item_row from public.assessment_items i where i.id = p_item_id and i.assessment_id = attempt_row.assessment_id;
  if not found or item_row.item_type <> 'short_text' or not exists (
    select 1 from public.assessment_answers ans where ans.attempt_id = p_attempt_id and ans.item_id = p_item_id and ans.is_correct is null
  ) then raise exception 'answer_not_pending_review'; end if;
  if p_points is null or p_points < 0 or p_points > item_row.points then raise exception 'invalid_awarded_points'; end if;
  update public.assessment_answers set points_awarded = p_points, is_correct = (p_points = item_row.points),
    reviewer_feedback = nullif(btrim(p_feedback), ''), graded_at = clock_timestamp()
    where attempt_id = p_attempt_id and item_id = p_item_id;
  select count(*) into pending_count from public.assessment_answers ans
    join public.assessment_items i on i.id = ans.item_id
    where ans.attempt_id = p_attempt_id and i.item_type = 'short_text' and ans.is_correct is null;
  update public.assessment_attempts set
    score = (select coalesce(sum(points_awarded), 0) from public.assessment_answers where attempt_id = p_attempt_id),
    manual_review_count = pending_count,
    status = case when pending_count = 0 then 'graded'::public.assessment_attempt_status else 'pending_review'::public.assessment_attempt_status end
    where id = p_attempt_id;
  insert into public.admin_audit_logs(admin_user_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), 'phase4_answer_graded', 'assessment_attempts', p_attempt_id::text,
      jsonb_build_object('item_id', p_item_id, 'points', p_points));
  if pending_count = 0 then perform public.phase4_record_attempt_result(p_attempt_id); end if;
end $f$;

-- Preserve actual Phase 3 lesson completions in the existing parent reports.
insert into public.learning_activity(student_user_id, activity_type, source_id, title, subject, occurred_at, details)
select p.owner_user_id, 'chapter_completed'::public.learning_activity_type,
  'phase3:lesson:' || l.id::text, l.title, s.name, p.completed_at,
  jsonb_build_object('lesson_id', l.id)
from public.student_learning_progress p
join public.learning_lessons l on l.id = p.lesson_id
join public.learning_courses c on c.id = l.course_id
join public.school_subjects s on s.id = c.subject_id
where p.completed_at is not null
on conflict do nothing;

create or replace function public.phase3_update_progress(p_lesson_id uuid, p_video_id uuid, p_position_seconds integer, p_last_section text, p_completed boolean)
returns void language plpgsql security definer set search_path = '' as $f$
declare was_completed boolean := false; lesson_title text; subject_name text;
begin
  perform public.phase2_require_role('student'::public.app_role);
  if (p_lesson_id is null) = (p_video_id is null) or p_position_seconds is null or p_position_seconds < 0
    or char_length(coalesce(p_last_section, '')) > 200 then raise exception 'invalid_progress'; end if;
  if p_lesson_id is not null and not public.phase3_lesson_readable(p_lesson_id)
    or p_video_id is not null and not public.phase3_video_readable(p_video_id) then raise exception 'content_not_eligible'; end if;
  if p_lesson_id is not null then
    select exists (select 1 from public.student_learning_progress p where p.owner_user_id = auth.uid()
      and p.lesson_id = p_lesson_id and p.completed_at is not null) into was_completed;
    insert into public.student_learning_progress(owner_user_id, lesson_id, video_id, last_position_seconds, last_section, completed_at, last_viewed_at, updated_at)
    values (auth.uid(), p_lesson_id, null, p_position_seconds, nullif(p_last_section, ''), case when p_completed then now() else null end, now(), now())
    on conflict (owner_user_id, lesson_id) do update set last_position_seconds = excluded.last_position_seconds,
      last_section = excluded.last_section, completed_at = coalesce(public.student_learning_progress.completed_at, excluded.completed_at),
      last_viewed_at = now(), updated_at = now();
    if p_completed and not was_completed then
      select l.title, s.name into lesson_title, subject_name from public.learning_lessons l
        join public.learning_courses c on c.id = l.course_id join public.school_subjects s on s.id = c.subject_id where l.id = p_lesson_id;
      insert into public.learning_activity(student_user_id, activity_type, source_id, title, subject, occurred_at, details)
      values (auth.uid(), 'chapter_completed'::public.learning_activity_type, 'phase3:lesson:' || p_lesson_id::text,
        coalesce(lesson_title, 'Leçon terminée'), subject_name, now(), jsonb_build_object('lesson_id', p_lesson_id))
      on conflict do nothing;
    end if;
  else
    insert into public.student_learning_progress(owner_user_id, lesson_id, video_id, last_position_seconds, last_section, completed_at, last_viewed_at, updated_at)
    values (auth.uid(), null, p_video_id, p_position_seconds, nullif(p_last_section, ''), case when p_completed then now() else null end, now(), now())
    on conflict (owner_user_id, video_id) do update set last_position_seconds = excluded.last_position_seconds,
      last_section = excluded.last_section, completed_at = coalesce(public.student_learning_progress.completed_at, excluded.completed_at),
      last_viewed_at = now(), updated_at = now();
  end if;
end $f$;

-- Server-only EduAI quota ledger: no prompt or response content is retained.
create table public.eduai_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default clock_timestamp()
);
create index eduai_usage_user_time_idx on public.eduai_usage_events(user_id, occurred_at desc);
alter table public.eduai_usage_events enable row level security;
revoke all on public.eduai_usage_events from public, anon, authenticated;
grant select, insert, delete on public.eduai_usage_events to service_role;

create or replace function public.phase4_eduai_consume_quota(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $f$
declare recent_count integer; daily_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' or p_user_id is null then raise exception 'service_role_required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  delete from public.eduai_usage_events where user_id = p_user_id and occurred_at < clock_timestamp() - interval '30 days';
  select count(*) filter (where occurred_at >= clock_timestamp() - interval '10 minutes'), count(*)
    into recent_count, daily_count from public.eduai_usage_events
    where user_id = p_user_id and occurred_at >= clock_timestamp() - interval '24 hours';
  if recent_count >= 10 or daily_count >= 50 then raise exception 'eduai_rate_limit' using errcode = '54000'; end if;
  insert into public.eduai_usage_events(user_id) values (p_user_id);
  return true;
end $f$;
revoke all on function public.phase4_eduai_consume_quota(uuid) from public, anon, authenticated;
grant execute on function public.phase4_eduai_consume_quota(uuid) to service_role;

revoke all on function public.phase4_admin_set_assessment_status(uuid, boolean),
  public.phase4_start_attempt(uuid), public.phase4_save_answer(uuid, uuid, jsonb),
  public.phase4_submit_attempt(uuid), public.phase4_get_attempt(uuid),
  public.phase4_admin_grade_short_answer(uuid, uuid, numeric, text), public.phase3_update_progress(uuid, uuid, integer, text, boolean)
  from public, anon;
grant execute on function public.phase4_admin_set_assessment_status(uuid, boolean),
  public.phase4_start_attempt(uuid), public.phase4_save_answer(uuid, uuid, jsonb),
  public.phase4_submit_attempt(uuid), public.phase4_get_attempt(uuid),
  public.phase4_admin_grade_short_answer(uuid, uuid, numeric, text), public.phase3_update_progress(uuid, uuid, integer, text, boolean)
  to authenticated;

-- The database enforces the same strict host allowlist as the browser parser.
create or replace function public.phase4_video_url_matches(p_provider text, p_url text)
returns boolean language sql immutable set search_path = '' as $f$
  select case
    when p_provider = 'youtube' then p_url ~* '^https://(www\.|m\.)?youtube\.com/watch\?([^#[:space:]]*&)?v=[A-Za-z0-9_-]{11}(&[^#[:space:]]*)?(#[^[:space:]]*)?$'
      or p_url ~* '^https://youtu\.be/[A-Za-z0-9_-]{11}(/?)(\?[^[:space:]]*)?(#[^[:space:]]*)?$'
      or p_url ~* '^https://(www\.)?youtube\.com/(embed|shorts)/[A-Za-z0-9_-]{11}/?(\?[^[:space:]]*)?(#[^[:space:]]*)?$'
      or p_url ~* '^https://www\.youtube-nocookie\.com/embed/[A-Za-z0-9_-]{11}/?(\?[^[:space:]]*)?(#[^[:space:]]*)?$'
    when p_provider = 'vimeo' then p_url ~* '^https://(www\.)?vimeo\.com/(video/)?[0-9]{6,12}/?(\?[^[:space:]]*)?(#[^[:space:]]*)?$'
      or p_url ~* '^https://player\.vimeo\.com/video/[0-9]{6,12}/?(\?[^[:space:]]*)?(#[^[:space:]]*)?$'
    else false
  end
$f$;
create or replace function public.phase4_enforce_video_url()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if not public.phase4_video_url_matches(new.provider, new.external_url) then raise exception 'invalid_video_url'; end if;
  return new;
end $f$;
create trigger phase4_video_url_guard before insert or update of provider, external_url on public.learning_videos
  for each row execute function public.phase4_enforce_video_url();
revoke all on function public.phase4_video_url_matches(text, text), public.phase4_enforce_video_url() from public, anon, authenticated;

-- Minimal administrative audit trail; answer keys and learner responses are deliberately excluded.
create or replace function public.phase4_audit_assessment_change()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare rid text; action_name text;
begin
  rid := coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id', to_jsonb(new)->>'item_id', to_jsonb(old)->>'item_id');
  action_name := 'phase4_' || lower(tg_op);
  insert into public.admin_audit_logs(admin_user_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), action_name, tg_table_name, rid, jsonb_build_object('assessment_id', coalesce(to_jsonb(new)->>'assessment_id', to_jsonb(old)->>'assessment_id')));
  return case when tg_op = 'DELETE' then old else new end;
end $f$;
do $f$ declare t text; begin
  foreach t in array array['assessments', 'assessment_items', 'assessment_answer_keys'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row when (public.phase3_user_has_role(''admin''::public.app_role)) execute function public.phase4_audit_assessment_change()', 'phase4_audit_' || t, t);
  end loop;
end $f$;
