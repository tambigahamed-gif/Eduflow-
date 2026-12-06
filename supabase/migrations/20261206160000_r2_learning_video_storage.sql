-- EduSchole: stockage des nouvelles vidéos pédagogiques dans Cloudflare R2.
-- Additif uniquement: les URL YouTube/Vimeo et les objets Supabase existants restent intacts.

create table public.learning_video_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.content_submissions(id) on delete cascade,
  video_id uuid unique references public.learning_videos(id) on delete restrict,
  storage_provider text not null default 'r2' check (storage_provider = 'r2'),
  object_key text not null unique check (char_length(object_key) between 1 and 1024),
  original_filename text not null check (char_length(original_filename) between 1 and 180),
  mime_type text not null check (mime_type = 'video/mp4'),
  file_size bigint not null check (file_size between 1 and 2147483648),
  status text not null default 'uploading' check (status in ('uploading','uploaded','approved','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.learning_video_upload_sessions (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.learning_video_files(id) on delete cascade,
  submission_id uuid not null references public.content_submissions(id) on delete cascade,
  teacher_user_id uuid not null references auth.users(id) on delete cascade,
  multipart_upload_id text not null,
  status text not null default 'uploading' check (status in ('uploading','completed','aborted','expired')),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(multipart_upload_id) between 1 and 1024)
);
create index learning_video_upload_sessions_owner_idx on public.learning_video_upload_sessions(teacher_user_id, status, expires_at);
create unique index learning_video_upload_one_active_per_submission_idx on public.learning_video_upload_sessions(submission_id) where status = 'uploading';

alter table public.learning_video_files enable row level security;
alter table public.learning_video_upload_sessions enable row level security;
revoke all on public.learning_video_files, public.learning_video_upload_sessions from anon, authenticated;

-- Le catalogue canonique reste learning_videos: R2 n'ajoute qu'une origine et un lien de fichier.
alter table public.learning_videos alter column external_url drop not null;
alter table public.learning_videos drop constraint if exists learning_videos_provider_check;
alter table public.learning_videos drop constraint if exists learning_videos_external_url_check;
alter table public.learning_videos add constraint learning_videos_provider_check check (provider in ('youtube','vimeo','r2'));
alter table public.learning_videos add constraint learning_videos_external_url_check check (
  (provider in ('youtube','vimeo') and external_url is not null and external_url ~ '^https://')
  or (provider='r2' and external_url is null)
);

-- La fonction Phase 4 demeure le garde-fou URL pour les fournisseurs externes.
create or replace function public.phase4_enforce_video_url()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.provider in ('youtube','vimeo') then
    if not public.phase4_video_url_matches(new.provider,new.external_url) then raise exception 'invalid_video_url'; end if;
  elsif new.provider='r2' then
    if new.external_url is not null or new.source_submission_id is null or not exists (
      select 1 from public.learning_video_files f
      where f.submission_id=new.source_submission_id and f.status in ('uploaded','approved')
    ) then raise exception 'invalid_r2_video'; end if;
  else raise exception 'invalid_video_provider'; end if;
  return new;
end $f$;

-- Quand le RPC admin Phase 3 promeut une soumission approuvée, rattacher son objet R2.
create or replace function public.phase5_attach_video_file()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.provider='r2' then
    update public.learning_video_files
      set video_id=new.id, status='approved', updated_at=now()
      where submission_id=new.source_submission_id and video_id is null and status='uploaded';
    if not found then raise exception 'r2_video_file_missing'; end if;
  end if;
  return new;
end $f$;
create trigger phase5_attach_video_file_after_insert
  after insert on public.learning_videos
  for each row execute function public.phase5_attach_video_file();
revoke all on function public.phase5_attach_video_file() from public, anon, authenticated;

comment on table public.learning_video_files is 'Correspondance privée entre les vidéos pédagogiques canoniques et leurs objets vidéo R2; aucun objet historique n’est déplacé.';
comment on table public.learning_video_upload_sessions is 'État serveur des sessions multipart R2 temporaires; opérations via backend authentifié uniquement.';
