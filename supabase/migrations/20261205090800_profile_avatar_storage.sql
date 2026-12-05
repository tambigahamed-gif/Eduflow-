-- Stockage privé et séparé des photos de profil; les buckets pédagogiques existants restent inchangés.
do $bucket$
begin
  if exists (
    select 1 from storage.buckets
    where id = 'eduflow-profile-avatars'
      and (
        public is distinct from false
        or file_size_limit is distinct from 5242880
        or allowed_mime_types is distinct from array['image/jpeg', 'image/png', 'image/webp']::text[]
      )
  ) then
    raise exception 'eduflow_profile_avatar_bucket_configuration_mismatch';
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('eduflow-profile-avatars', 'eduflow-profile-avatars', false, 5242880,
    array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;
end;
$bucket$;

create policy eduflow_profile_avatar_select_own
  on storage.objects for select to authenticated
  using (
    bucket_id = 'eduflow-profile-avatars'
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy eduflow_profile_avatar_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'eduflow-profile-avatars'
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy eduflow_profile_avatar_update_own
  on storage.objects for update to authenticated
  using (
    bucket_id = 'eduflow-profile-avatars'
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'eduflow-profile-avatars'
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy eduflow_profile_avatar_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'eduflow-profile-avatars'
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
