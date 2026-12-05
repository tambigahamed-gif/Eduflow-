-- Rollback manuel. Il refuse de supprimer le bucket si des photos y sont encore stockées.
do $rollback$
begin
  if exists (select 1 from storage.objects where bucket_id = 'eduflow-profile-avatars') then
    raise exception 'eduflow_profile_avatar_bucket_not_empty_export_or_remove_objects_first';
  end if;
end;
$rollback$;

drop policy if exists eduflow_profile_avatar_select_own on storage.objects;
drop policy if exists eduflow_profile_avatar_insert_own on storage.objects;
drop policy if exists eduflow_profile_avatar_update_own on storage.objects;
drop policy if exists eduflow_profile_avatar_delete_own on storage.objects;
delete from storage.buckets where id = 'eduflow-profile-avatars';
