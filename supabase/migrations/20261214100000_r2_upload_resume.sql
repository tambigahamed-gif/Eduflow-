-- Additive metadata needed to verify that a selected file matches a resumable upload.
alter table public.learning_video_files
  add column file_last_modified bigint;

alter table public.learning_video_files
  add constraint learning_video_files_file_last_modified_nonnegative
  check (file_last_modified is null or file_last_modified >= 0);

-- Preserve the exact multipart object key even if a later upload attempt replaces the file row's key.
alter table public.learning_video_upload_sessions
  add column object_key text;

alter table public.learning_video_upload_sessions
  add constraint learning_video_upload_sessions_object_key_length
  check (object_key is null or char_length(object_key) between 1 and 1024);
