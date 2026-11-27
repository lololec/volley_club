-- ============================================================
--  Volley Club : création de la base de données (Supabase)
--
--  Colle tout ce fichier dans Supabase > SQL Editor > Run.
--  Il peut être relancé sans rien perdre.
--
--  Le code admin n'est PAS dans ce fichier (le dépôt GitHub est public).
--  Après l'avoir lancé, définis ton code avec cette ligne, seule,
--  dans une nouvelle requête du SQL Editor :
--
--      select public.set_admin_code('ton-code-de-8-caracteres-ou-plus');
--
--  Pour changer le code ou le retrouver si tu l'as oublié, relance
--  simplement cette même ligne avec un nouveau code.
-- ============================================================

-- 1) Une seule table pour toutes les données de l'appli
create table if not exists public.docs (
  col  text  not null,
  id   text  not null,
  data jsonb not null default '{}'::jsonb,
  primary key (col, id)
);

-- Accélère la lecture des inscriptions par date
create index if not exists docs_signups_date
  on public.docs ((data->>'d')) where col = 'signups';

-- 2) Le code admin (stocké haché, jamais lisible par les visiteurs)
create table if not exists public.admin_cfg (
  id        int  primary key default 1 check (id = 1),
  salt      text not null,
  code_hash text not null
);

-- (le code est défini avec set_admin_code, voir plus bas)

-- 3) Droits d'accès
--    Tout le monde LIT les données.
--    Tout le monde peut écrire les inscriptions (signups) et les équipes (teams).
--    Adhérents, niveaux, créneaux et événements : écriture réservée à l'admin (code).
alter table public.docs      enable row level security;
alter table public.admin_cfg enable row level security;

revoke all on public.admin_cfg from anon, authenticated;
revoke all on public.docs      from anon, authenticated;
grant select, insert, update, delete on public.docs to anon;

drop policy if exists docs_lecture  on public.docs;
drop policy if exists docs_ajout    on public.docs;
drop policy if exists docs_modif    on public.docs;
drop policy if exists docs_suppr    on public.docs;

create policy docs_lecture on public.docs for select to anon
  using (true);

create policy docs_ajout on public.docs for insert to anon
  with check (col in ('signups', 'teams')
              and length(id) <= 120
              and pg_column_size(data) < 20000);

create policy docs_modif on public.docs for update to anon
  using (col in ('signups', 'teams'))
  with check (col in ('signups', 'teams')
              and length(id) <= 120
              and pg_column_size(data) < 20000);

create policy docs_suppr on public.docs for delete to anon
  using (col in ('signups', 'teams'));

-- 4) Fonctions admin : vérification du code et écriture protégée
create or replace function public.admin_check(p_code text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare ok boolean;
begin
  select code_hash = encode(sha256(convert_to(salt || coalesce(p_code, ''), 'utf8')), 'hex')
    into ok from public.admin_cfg where id = 1;
  if coalesce(ok, false) then return true; end if;
  perform pg_sleep(1);          -- ralentit les essais au hasard
  return false;
end $$;

create or replace function public.admin_write(
  p_code text, p_op text, p_col text, p_id text, p_data jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.admin_check(p_code) then
    raise exception 'code_invalide' using errcode = '28000';
  end if;
  if p_col not in ('members', 'levels', 'slots', 'events') then
    raise exception 'collection_interdite' using errcode = '42501';
  end if;
  if length(p_id) > 120 or pg_column_size(p_data) >= 20000 then
    raise exception 'donnees_trop_grandes' using errcode = '22001';
  end if;

  if p_op = 'set' then
    insert into public.docs (col, id, data) values (p_col, p_id, p_data)
    on conflict (col, id) do update set data = excluded.data;
  elsif p_op = 'update' then
    update public.docs set data = docs.data || p_data where col = p_col and id = p_id;
  elsif p_op = 'delete' then
    delete from public.docs where col = p_col and id = p_id;
  else
    raise exception 'operation_inconnue' using errcode = '22023';
  end if;
end $$;

revoke all on function public.admin_check(text) from public;
revoke all on function public.admin_write(text, text, text, text, jsonb) from public;
grant execute on function public.admin_check(text) to anon;
grant execute on function public.admin_write(text, text, text, text, jsonb) to anon;

-- 5) Définir ou changer le code admin (réservé au propriétaire du projet)
create or replace function public.set_admin_code(p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
declare s text;
begin
  if length(coalesce(p_code, '')) < 8 then
    raise exception 'Code trop court : 8 caractères minimum';
  end if;
  s := md5(random()::text || clock_timestamp()::text);
  insert into public.admin_cfg (id, salt, code_hash)
  values (1, s, encode(sha256(convert_to(s || p_code, 'utf8')), 'hex'))
  on conflict (id) do update
    set salt = excluded.salt, code_hash = excluded.code_hash;
end $$;

revoke all on function public.set_admin_code(text) from public, anon, authenticated;

-- Facultatif : supprimer les inscriptions de plus de 90 jours (à lancer de temps en temps)
-- delete from public.docs
--  where col = 'signups' and data->>'d' < to_char(current_date - 90, 'YYYY-MM-DD');
