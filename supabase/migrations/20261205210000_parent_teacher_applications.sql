-- Harmonisation locale des comptes parent et candidatures enseignant.
-- Migration additive : aucune table/donnée existante n'est supprimée ni RLS désactivée.

create type public.teacher_application_status as enum
  ('pending', 'in_review', 'changes_requested', 'approved', 'rejected');

alter table public.parent_profiles
  add column phone text not null default '' check (char_length(phone) <= 40);

alter table public.role_applications
  add column review_status public.teacher_application_status not null default 'pending',
  add column contact_email text not null default '' check (char_length(contact_email) <= 320),
  add column phone text not null default '' check (char_length(phone) <= 40),
  add column city text not null default '' check (char_length(city) <= 120),
  add column country text not null default '' check (char_length(country) <= 120),
  add column degrees text not null default '' check (char_length(degrees) <= 2000),
  add column specialty text not null default '' check (char_length(specialty) <= 300),
  add column experience text not null default '' check (char_length(experience) <= 3000),
  add column motivation text not null default '' check (char_length(motivation) <= 3000);

-- Needed as a composite FK while retaining the original unique(user_id, requested_role).
alter table public.role_applications
  add constraint role_applications_id_user_unique unique (id, user_id);

create table public.teacher_application_reviews (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.role_applications(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete restrict,
  status public.teacher_application_status not null,
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);
create index teacher_application_reviews_application_idx
  on public.teacher_application_reviews(application_id, created_at desc);

create table public.teacher_application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.role_applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique check (char_length(object_path) <= 500),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  file_size bigint not null check (file_size between 1 and 15728640),
  created_at timestamptz not null default now(),
  unique (application_id, object_path),
  foreign key (application_id, user_id)
    references public.role_applications(id, user_id) on delete cascade
);

alter table public.teacher_application_reviews enable row level security;
alter table public.teacher_application_documents enable row level security;
revoke all on public.teacher_application_reviews, public.teacher_application_documents from public, anon, authenticated;
grant select, insert, delete on public.teacher_application_documents to authenticated;
grant select on public.teacher_application_reviews to authenticated;

create policy teacher_application_reviews_owner_admin_read
  on public.teacher_application_reviews for select to authenticated
  using (
    exists (select 1 from public.role_applications a where a.id = application_id and a.user_id = (select auth.uid()))
    or public.phase2_user_has_role('admin'::public.app_role)
  );

create policy teacher_application_documents_owner_admin_read
  on public.teacher_application_documents for select to authenticated
  using (user_id = (select auth.uid()) or public.phase2_user_has_role('admin'::public.app_role));
create policy teacher_application_documents_owner_insert
  on public.teacher_application_documents for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.role_applications a
      where a.id = application_id and a.user_id = (select auth.uid())
        and a.requested_role = 'teacher'
        and a.review_status in ('pending', 'changes_requested')
    )
  );
create policy teacher_application_documents_owner_delete
  on public.teacher_application_documents for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.role_applications a
      where a.id = application_id and a.user_id = (select auth.uid())
        and a.review_status in ('pending', 'changes_requested')
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eduschole-teacher-applications', 'eduschole-teacher-applications', false, 15728640,
        array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

do $bucket$
begin
  if exists (
    select 1 from storage.buckets
    where id = 'eduschole-teacher-applications'
      and (public is true or file_size_limit is distinct from 15728640
        or allowed_mime_types is distinct from array['application/pdf', 'image/jpeg', 'image/png'])
  ) then
    raise exception 'teacher_application_bucket_must_be_private_and_limited';
  end if;
end;
$bucket$;

create policy eduschole_teacher_applications_read
  on storage.objects for select to authenticated
  using (
    bucket_id = 'eduschole-teacher-applications'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.phase2_user_has_role('admin'::public.app_role)
    )
  );
create policy eduschole_teacher_applications_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'eduschole-teacher-applications'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.role_applications a
      where a.user_id = (select auth.uid()) and a.requested_role = 'teacher'
        and a.review_status in ('pending', 'changes_requested')
    )
  );
create policy eduschole_teacher_applications_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'eduschole-teacher-applications'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.role_applications a
      where a.user_id = (select auth.uid()) and a.requested_role = 'teacher'
        and a.review_status in ('pending', 'changes_requested')
    )
  );

-- Public registration may select only a basic student or parent account. Auth metadata is
-- untrusted; this allowlist can never yield teacher/admin and all privileged roles remain server-admin only.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  public_role public.app_role;
  contact_phone text;
begin
  public_role := case
    when new.raw_user_meta_data ->> 'requested_public_role' = 'parent'
      then 'parent'::public.app_role
    else 'student'::public.app_role
  end;
  contact_phone := left(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), 40);

  insert into public.profiles (user_id, first_name, last_name, avatar_url)
  values (
    new.id,
    left(btrim(coalesce(
      nullif(new.raw_user_meta_data ->> 'first_name', ''),
      nullif(new.raw_user_meta_data ->> 'given_name', ''),
      split_part(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), ' ', 1), ''
    )), 80),
    left(btrim(coalesce(
      nullif(new.raw_user_meta_data ->> 'last_name', ''),
      nullif(new.raw_user_meta_data ->> 'family_name', ''),
      nullif(btrim(substr(
        coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
        length(split_part(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), ' ', 1)) + 1
      )), '')
    )), 80),
    coalesce(nullif(new.raw_user_meta_data ->> 'avatar_url', ''), nullif(new.raw_user_meta_data ->> 'picture', ''))
  ) on conflict (user_id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, public_role)
  on conflict (user_id, role) do nothing;

  if public_role = 'parent'::public.app_role then
    insert into public.parent_profiles (user_id, phone)
    values (new.id, contact_phone)
    on conflict (user_id) do update set phone = excluded.phone;
  end if;
  return new;
end;
$function$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.phase5_update_parent_phone(p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not public.phase2_user_has_role('parent'::public.app_role) then
    raise exception 'parent_role_required' using errcode = '42501';
  end if;
  if p_phone is null or char_length(btrim(p_phone)) > 40 then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  update public.parent_profiles set phone = btrim(p_phone) where user_id = auth.uid();
  if not found then raise exception 'parent_profile_missing' using errcode = 'P0002'; end if;
end;
$function$;
revoke all on function public.phase5_update_parent_phone(text) from public, anon;
grant execute on function public.phase5_update_parent_phone(text) to authenticated;

create or replace function public.phase5_save_teacher_application(
  p_phone text, p_city text, p_country text, p_degrees text, p_specialty text,
  p_experience text, p_presentation text, p_motivation text,
  p_subjects text[], p_levels text[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  application_id uuid;
  account_email text;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if public.phase2_user_has_role('teacher'::public.app_role) then
    raise exception 'teacher_role_already_active' using errcode = '23505';
  end if;
  if p_phone is null or char_length(btrim(p_phone)) not between 5 and 40
     or p_city is null or char_length(btrim(p_city)) not between 1 and 120
     or p_country is null or char_length(btrim(p_country)) not between 1 and 120
     or p_degrees is null or char_length(btrim(p_degrees)) not between 1 and 2000
     or p_specialty is null or char_length(btrim(p_specialty)) not between 1 and 300
     or p_experience is null or char_length(btrim(p_experience)) > 3000
     or p_presentation is null or char_length(btrim(p_presentation)) not between 1 and 2000
     or p_motivation is null or char_length(btrim(p_motivation)) not between 1 and 3000
     or coalesce(cardinality(p_subjects), 0) not between 1 and 30
     or coalesce(cardinality(p_levels), 0) not between 1 and 30 then
    raise exception 'teacher_application_fields_invalid' using errcode = '22023';
  end if;
  account_email := left(coalesce(auth.jwt() ->> 'email', ''), 320);
  insert into public.role_applications (
    user_id, requested_role, presentation, subjects, levels, status, review_status,
    contact_email, phone, city, country, degrees, specialty, experience, motivation,
    review_note, reviewer_id, reviewed_at, updated_at
  ) values (
    auth.uid(), 'teacher', left(btrim(p_presentation), 2000), p_subjects, p_levels, 'pending', 'pending',
    account_email, left(btrim(p_phone), 40), left(btrim(p_city), 120), left(btrim(p_country), 120),
    left(btrim(p_degrees), 2000), left(btrim(p_specialty), 300), left(btrim(p_experience), 3000),
    left(btrim(p_motivation), 3000), null, null, null, now()
  ) on conflict (user_id, requested_role) do update set
    presentation = excluded.presentation, subjects = excluded.subjects, levels = excluded.levels,
    status = 'pending', review_status = 'pending', contact_email = excluded.contact_email,
    phone = excluded.phone, city = excluded.city, country = excluded.country,
    degrees = excluded.degrees, specialty = excluded.specialty, experience = excluded.experience,
    motivation = excluded.motivation, review_note = null, reviewer_id = null, reviewed_at = null,
    updated_at = now()
  where public.role_applications.review_status in ('pending', 'changes_requested', 'rejected')
  returning id into application_id;
  if application_id is null then raise exception 'application_not_editable_in_current_status' using errcode = '55000'; end if;
  return application_id;
end;
$function$;
revoke all on function public.phase5_save_teacher_application(text,text,text,text,text,text,text,text,text[],text[]) from public, anon;
grant execute on function public.phase5_save_teacher_application(text,text,text,text,text,text,text,text,text[],text[]) to authenticated;

create or replace function public.phase5_review_teacher_application(
  p_application_id uuid, p_status public.teacher_application_status, p_note text default ''
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  application public.role_applications%rowtype;
begin
  if not public.phase2_user_has_role('admin'::public.app_role) then
    raise exception 'admin_role_required' using errcode = '42501';
  end if;
  if p_status not in ('in_review', 'changes_requested', 'approved', 'rejected') then
    raise exception 'invalid_teacher_application_review_status' using errcode = '22023';
  end if;
  if p_status in ('changes_requested', 'rejected') and char_length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'review_note_required' using errcode = '22023';
  end if;
  select * into application from public.role_applications
   where id = p_application_id and requested_role = 'teacher' for update;
  if not found then raise exception 'teacher_application_not_found' using errcode = 'P0002'; end if;
  if application.review_status = 'approved' then raise exception 'application_already_approved' using errcode = '55000'; end if;

  update public.role_applications set
    review_status = p_status,
    status = case when p_status = 'approved' then 'approved'::public.role_application_status
                  when p_status = 'rejected' then 'rejected'::public.role_application_status
                  else 'pending'::public.role_application_status end,
    review_note = nullif(left(btrim(coalesce(p_note, '')), 2000), ''),
    reviewer_id = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = p_application_id;

  insert into public.teacher_application_reviews(application_id, reviewer_id, status, note)
  values (p_application_id, auth.uid(), p_status, left(btrim(coalesce(p_note, '')), 2000));

  if p_status = 'approved' then
    insert into public.user_roles(user_id, role) values (application.user_id, 'teacher') on conflict do nothing;
    insert into public.teacher_profiles(user_id, presentation, subjects, levels, is_active, verified_by, verified_at)
    values (application.user_id, application.presentation, application.subjects, application.levels, true, auth.uid(), now())
    on conflict (user_id) do update set is_active = true, presentation = excluded.presentation,
      subjects = excluded.subjects, levels = excluded.levels, verified_by = auth.uid(), verified_at = now(), updated_at = now();
  end if;

  perform public.phase2_add_notification(
    application.user_id, 'role_application'::public.notification_kind,
    'Mise à jour de votre candidature enseignant',
    left(case p_status when 'in_review' then 'Votre dossier est en cours d’examen.'
      when 'changes_requested' then 'Des informations complémentaires sont demandées : ' || left(btrim(p_note), 1900)
      when 'approved' then 'Votre candidature est acceptée. Votre espace enseignant est activé.'
      else 'Votre candidature est refusée. Motif : ' || left(btrim(p_note), 1900) end, 2000),
    auth.uid()
  );
  insert into public.admin_audit_logs(admin_user_id, action, target_user_id, entity_type, entity_id, metadata)
  values (auth.uid(), 'review_teacher_application', application.user_id, 'role_application', p_application_id::text,
    jsonb_build_object('status', p_status, 'note', left(btrim(coalesce(p_note, '')), 2000)));
end;
$function$;
revoke all on function public.phase5_review_teacher_application(uuid, public.teacher_application_status, text) from public, anon;
grant execute on function public.phase5_review_teacher_application(uuid, public.teacher_application_status, text) to authenticated;

-- Candidate application rows remain non-writable by clients; the SECURITY DEFINER RPC is the only submit path.
create policy parent_profiles_update_self_phone
  on public.parent_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant update (phone) on public.parent_profiles to authenticated;

comment on table public.teacher_application_documents is
  'Métadonnées des justificatifs de candidature; fichiers dans un bucket privé, candidat propriétaire et administrateurs seulement.';

-- Preserve the legacy admin entry point, but route teacher decisions through the full,
-- historized review workflow so no older UI can bypass it. Parent applications keep Phase 2 behavior.
create or replace function public.phase2_review_role_application(
  p_application_id uuid, p_approve boolean, p_note text default null
) returns void
language plpgsql security definer set search_path = ''
as $function$
declare application public.role_applications%rowtype;
begin
  perform public.phase2_require_role('admin'::public.app_role);
  select * into application from public.role_applications where id = p_application_id for update;
  if not found then raise exception 'application_not_found'; end if;
  if application.requested_role = 'teacher' then
    perform public.phase5_review_teacher_application(
      p_application_id,
      case when p_approve then 'approved'::public.teacher_application_status else 'rejected'::public.teacher_application_status end,
      coalesce(p_note, '')
    );
    return;
  end if;
  if application.status <> 'pending' then raise exception 'application_not_pending'; end if;
  update public.role_applications
     set status = case when p_approve then 'approved'::public.role_application_status else 'rejected'::public.role_application_status end,
         review_note = left(coalesce(p_note, ''), 2000), reviewer_id = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = p_application_id;
  if p_approve then
    insert into public.user_roles (user_id, role) values (application.user_id, application.requested_role) on conflict do nothing;
    insert into public.parent_profiles (user_id) values (application.user_id) on conflict do nothing;
  end if;
  perform public.phase2_add_notification(
    application.user_id, 'role_application'::public.notification_kind,
    case when p_approve then 'Votre demande d’accès a été approuvée' else 'Votre demande d’accès a été examinée' end,
    case when p_approve then 'Le rôle demandé est maintenant disponible dans eduschole.' else coalesce(nullif(btrim(p_note), ''), 'La demande n’a pas été approuvée.') end,
    auth.uid()
  );
  insert into public.admin_audit_logs (admin_user_id, action, target_user_id, entity_type, entity_id, metadata)
  values (auth.uid(), 'review_role_application', application.user_id, 'role_application', p_application_id::text,
    jsonb_build_object('role', application.requested_role, 'approved', p_approve));
end;
$function$;
