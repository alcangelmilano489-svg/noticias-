create table if not exists public.site_channels (
  id text primary key check (id = 'main'),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_channel_editors (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.site_channels enable row level security;
alter table public.site_channel_editors enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.site_channels to anon, authenticated;
grant insert, update on public.site_channels to authenticated;
grant select on public.site_channel_editors to authenticated;

create or replace function public.is_site_channel_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.site_channel_editors
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_site_channel_editor() from public;
grant execute on function public.is_site_channel_editor() to authenticated;

drop policy if exists "Anyone can read site channels" on public.site_channels;
create policy "Anyone can read site channels"
  on public.site_channels
  for select
  to anon, authenticated
  using (id = 'main');

drop policy if exists "Listed editors can insert site channels" on public.site_channels;
create policy "Listed editors can insert site channels"
  on public.site_channels
  for insert
  to authenticated
  with check (id = 'main' and (select public.is_site_channel_editor()));

drop policy if exists "Listed editors can update site channels" on public.site_channels;
create policy "Listed editors can update site channels"
  on public.site_channels
  for update
  to authenticated
  using (id = 'main' and (select public.is_site_channel_editor()))
  with check (id = 'main' and (select public.is_site_channel_editor()));

drop policy if exists "Editors can read their own access row" on public.site_channel_editors;
create policy "Editors can read their own access row"
  on public.site_channel_editors
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create table if not exists public.noticias (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.noticias add column if not exists data jsonb;
alter table public.noticias add column if not exists created_at timestamptz not null default now();

alter table public.noticias enable row level security;

grant select, insert, update, delete on public.noticias to anon, authenticated;

drop policy if exists "Anyone can read noticias" on public.noticias;
create policy "Anyone can read noticias"
  on public.noticias
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can write noticias" on public.noticias;
create policy "Anyone can write noticias"
  on public.noticias
  for all
  to anon, authenticated
  using (true)
  with check (true);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'noticias'
  ) then
    execute 'alter publication supabase_realtime add table public.noticias';
  end if;
end
$$;
insert into public.site_channel_editors (user_id)
values ('efd549f6-8859-4851-92b7-95cc085e7e137')
on conflict (user_id) do nothing;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'site_channels'
  ) then
    execute 'alter publication supabase_realtime add table public.site_channels';
  end if;
end
$$;
