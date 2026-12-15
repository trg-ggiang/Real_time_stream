-- Public club search cache only. Never store queries or student data.
begin;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = pg_catalog, extensions, public;

create table public.club_embeddings (
  club_id uuid primary key references public.clubs(club_id) on delete cascade,
  model text not null check (length(model) between 1 and 100),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  embedding vector(768) not null,
  updated_at timestamptz not null default now()
);
alter table public.club_embeddings enable row level security;
revoke all on public.club_embeddings from public, anon, authenticated, service_role;
grant select, insert, update on public.club_embeddings to service_role;
commit;
