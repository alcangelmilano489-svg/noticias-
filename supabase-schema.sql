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

-- ============================================================
-- Tabla de noticias (noticias publicadas desde el panel editorial)
-- La página guarda cada noticia completa en la columna jsonb `data`.
-- OJO: si la tabla se creó a mano en el Table Editor (id bigint
-- autoincremental, columnas titulo/contenido/...), la migración de
-- abajo la corrige: convierte `id` a text y elimina las columnas que
-- la página no usa. Es segura de ejecutar varias veces; si la tabla
-- ya tiene la forma correcta, no cambia nada.
-- ============================================================

create table if not exists public.noticias (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 1) Si `id` es bigint (autoincremental) u otro tipo, convertirlo a text.
do $$
declare
  v_type text;
begin
  select udt_name into v_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'noticias'
    and column_name = 'id';

  if v_type is not null and v_type <> 'text' then
    execute 'alter table public.noticias alter column id drop identity if exists';
    execute 'alter table public.noticias alter column id drop default';
    execute 'alter table public.noticias alter column id type text using id::text';
  end if;
end
$$;

-- 2) Columnas canónicas con valores por defecto.
alter table public.noticias add column if not exists data jsonb;
alter table public.noticias add column if not exists created_at timestamptz not null default now();

update public.noticias set data = '{}'::jsonb where data is null;
alter table public.noticias alter column data set default '{}'::jsonb;
alter table public.noticias alter column data set not null;
alter table public.noticias alter column created_at set default now();

-- 3) Quitar las columnas de la tabla creada a mano (titulo, contenido,
--    resumen, categoria, tipo_media, imagen_url, video_url, media_urls,
--    fecha_publicacion...). La página no las usa: todo va en `data`.
do $$
declare
  v_column text;
begin
  for v_column in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'noticias'
      and column_name not in ('id', 'data', 'created_at')
  loop
    execute format('alter table public.noticias drop column %I cascade', v_column);
  end loop;
end
$$;

-- 4) Garantizar la clave primaria sobre `id`.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.noticias'::regclass
      and contype = 'p'
  ) then
    alter table public.noticias add primary key (id);
  end if;
end
$$;

-- 5) Bucket público para las fotos y videos de las noticias.
--    Sin este bucket, las imágenes solo existirían en el dispositivo
--    que las subió; con bucket, cualquier visitante las ve.
insert into storage.buckets (id, name, public)
values ('noticias-media', 'noticias-media', true)
on conflict (id) do update set public = true;

drop policy if exists "noticias-media public read" on storage.objects;
create policy "noticias-media public read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'noticias-media');

drop policy if exists "noticias-media insert" on storage.objects;
create policy "noticias-media insert"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'noticias-media');

drop policy if exists "noticias-media update" on storage.objects;
create policy "noticias-media update"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'noticias-media')
  with check (bucket_id = 'noticias-media');

drop policy if exists "noticias-media delete" on storage.objects;
create policy "noticias-media delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'noticias-media');

alter table public.noticias enable row level security;

grant select, insert, update, delete on public.noticias to anon, authenticated;

drop policy if exists "Anyone can read noticias" on public.noticias;
create policy "Anyone can read noticias"
  on public.noticias
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can write noticias" on public.noticias;
drop policy if exists "Solo el editor puede escribir noticias" on public.noticias;
create policy "Solo el editor puede escribir noticias"
  on public.noticias
  for all
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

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

create table if not exists public.boletin_suscriptores (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (position('@' in email) > 1),
  created_at timestamptz not null default now()
);

alter table public.boletin_suscriptores enable row level security;

grant insert on public.boletin_suscriptores to anon, authenticated;

drop policy if exists "Anyone can subscribe to the newsletter" on public.boletin_suscriptores;
create policy "Anyone can subscribe to the newsletter"
  on public.boletin_suscriptores
  for insert
  to anon, authenticated
  with check (position('@' in email) > 1);

-- Recargar el caché de esquema de PostgREST tras estos cambios.
notify pgrst, 'reload schema';

-- ============================================================
-- Tabla de comentarios (pública, con moderación del editor)
-- ============================================================
create table if not exists public.comentarios (
  id uuid primary key default gen_random_uuid(),
  noticia_id text not null references public.noticias(id) on delete cascade,
  autor text not null check (length(autor) between 1 and 80),
  contenido text not null check (length(contenido) between 1 and 2000),
  email text check (position('@' in email) > 1),
  aprobado boolean not null default false,
  creado_en timestamptz not null default now()
);

alter table public.comentarios enable row level security;

grant select on public.comentarios to anon, authenticated;
grant insert on public.comentarios to anon, authenticated;
grant update, delete on public.comentarios to authenticated;

drop policy if exists "Anyone can read approved comments" on public.comentarios;
create policy "Anyone can read approved comments"
  on public.comentarios for select to anon, authenticated
  using (aprobado = true);

drop policy if exists "Editor can read all comments" on public.comentarios;
create policy "Editor can read all comments"
  on public.comentarios for select to authenticated
  using (true);

drop policy if exists "Anyone can insert comments" on public.comentarios;
create policy "Anyone can insert comments"
  on public.comentarios for insert to anon, authenticated
  with check (true);

drop policy if exists "Editor can moderate comments" on public.comentarios;
create policy "Editor can moderate comments"
  on public.comentarios for update to authenticated
  using (true) with check (true);

drop policy if exists "Editor can delete comments" on public.comentarios;
create policy "Editor can delete comments"
  on public.comentarios for delete to authenticated
  using (true);

create index if not exists idx_comentarios_noticia
  on public.comentarios (noticia_id, creado_en desc);

-- Trigger: cuando se publica una noticia, dispara la Edge Function del boletín
create or replace function public.notificar_nueva_publicacion()
returns trigger language plpgsql as $$
begin
  if (TG_OP = 'INSERT' or TG_OP = 'UPDATE') and
     new.data->>'status' = 'published' and
     (old.data is null or old.data->>'status' <> 'published') then
    perform net.http_post(
      url := current_setting('app.boletin_webhook_url', true) || '/enviar-boletin',
      headers := '{"Content-Type": "application/json", "Authorization": "Bearer " || current_setting("app.boletin_webhook_secret", true)}'::jsonb,
      body := jsonb_build_object('trigger', 'auto', 'noticia_id', new.id)::jsonb
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_notificar_nueva_publicacion on public.noticias;
create trigger trg_notificar_nueva_publicacion
after insert or update on public.noticias
for each row execute function public.notificar_nueva_publicacion();

-- Configura estos valores en Supabase → Database → Settings → Custom Config (o via SQL):
-- alter system set app.boletin_webhook_url = 'https://TU-PROYECTO.supabase.co/functions/v1';
-- alter system set app.boletin_webhook_secret = 'TU_SECRETO_COMPARTIDO';
-- select pg_reload_conf();

notify pgrst, 'reload schema';
