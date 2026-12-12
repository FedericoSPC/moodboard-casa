-- Moodboard casa · schema Supabase
-- Incolla tutto in Supabase › SQL Editor › New query e premi Run. Si può rieseguire senza danni.

-- Chi può usare il moodboard (le righe si aggiungono con seed.sql o a mano)
create table if not exists public.members (
  email text primary key,
  name  text not null,
  owner boolean not null default false
);

create or replace function public.me() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where lower(email) = public.me())
$$;

-- Stanze e temi
create table if not exists public.groups (
  id   text primary key,
  name text not null,
  kind text not null default 'tema' check (kind in ('stanza', 'tema')),
  sort int  not null default 100,
  created_at timestamptz not null default now()
);

-- Immagini: stanze/temi ed eliminazione sono condivisi
create table if not exists public.images (
  id   text primary key,
  path text,                       -- percorso nello storage, null finché non caricata
  w int, h int,
  g text[] not null default '{}',  -- id di stanze e temi
  x boolean not null default false, -- eliminata (nel cestino)
  source text,                     -- pagina da cui arriva
  added_by text default public.me(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Giudizio e nota: uno per persona
create table if not exists public.votes (
  image_id text not null references public.images(id) on delete cascade,
  email text not null default public.me(),
  s text not null default '' check (s in ('', 'love', 'maybe', 'no')),
  n text not null default '',
  updated_at timestamptz not null default now(),
  primary key (image_id, email)
);

alter table public.members enable row level security;
alter table public.groups  enable row level security;
alter table public.images  enable row level security;
alter table public.votes   enable row level security;

drop policy if exists mb_members_read on public.members;
create policy mb_members_read on public.members for select to authenticated using (public.is_member());

drop policy if exists mb_groups_all on public.groups;
create policy mb_groups_all on public.groups for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists mb_images_all on public.images;
create policy mb_images_all on public.images for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists mb_votes_read on public.votes;
create policy mb_votes_read on public.votes for select to authenticated using (public.is_member());
drop policy if exists mb_votes_write on public.votes;
create policy mb_votes_write on public.votes for all to authenticated
  using (public.is_member() and email = public.me())
  with check (public.is_member() and email = public.me());

-- Accesso alle tabelle tramite le API (serve se "Grant API access to new tables" è disattivato)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.members, public.groups, public.images, public.votes to authenticated;
grant execute on function public.me(), public.is_member() to authenticated;

-- Spazio privato per le foto
insert into storage.buckets (id, name, public) values ('moodboard', 'moodboard', false)
on conflict (id) do nothing;

drop policy if exists mb_files_read on storage.objects;
create policy mb_files_read on storage.objects for select to authenticated using (bucket_id = 'moodboard' and public.is_member());
drop policy if exists mb_files_insert on storage.objects;
create policy mb_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'moodboard' and public.is_member());
drop policy if exists mb_files_update on storage.objects;
create policy mb_files_update on storage.objects for update to authenticated using (bucket_id = 'moodboard' and public.is_member());
drop policy if exists mb_files_delete on storage.objects;
create policy mb_files_delete on storage.objects for delete to authenticated using (bucket_id = 'moodboard' and public.is_member());

-- Stanze (dalla planimetria) e temi di partenza
insert into public.groups (id, name, kind, sort) values
  ('ingresso', 'Ingresso', 'stanza', 1),
  ('salotto', 'Salotto', 'stanza', 2),
  ('cucina', 'Pranzo e cucina', 'stanza', 3),
  ('matrimoniale', 'Camera matrimoniale', 'stanza', 4),
  ('singola', 'Camera singola', 'stanza', 5),
  ('studio', 'Studio', 'stanza', 6),
  ('bagno', 'Bagno', 'stanza', 7),
  ('terrazzo', 'Terrazzo e balcone', 'stanza', 8),
  ('mansarda', 'Mansarda', 'stanza', 9),
  ('ripostigli', 'Ripostigli e storage', 'stanza', 10),
  ('t-materiali', 'Materiali e texture', 'tema', 20),
  ('t-colore', 'Colore', 'tema', 21),
  ('t-luce', 'Luce e lampade', 'tema', 22),
  ('t-divisori', 'Divisori e aperture', 'tema', 23),
  ('t-sumisura', 'Arredi su misura', 'tema', 24),
  ('t-diy', 'Fai da te', 'tema', 25),
  ('t-verde', 'Piante', 'tema', 26),
  ('c-arte', 'Quadri e stampe', 'tema', 27),
  ('c-fuori', 'Fuori tema', 'tema', 28)
on conflict (id) do nothing;
