-- =====================================================================
-- Code de la route · SaaS auto-écoles · schéma Supabase
-- À coller une seule fois dans Supabase › SQL Editor › New query › Run.
-- Le script peut être relancé : il remplace les fonctions et les règles.
-- =====================================================================

-- ---------- Tables ----------------------------------------------------
create table if not exists public.ecoles (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[A-Z0-9]{3,12}$'),
  nom           text not null,
  ville         text,
  code_moniteur text not null default upper(substr(md5(random()::text), 1, 6)),
  code_gerant   text not null default upper(substr(md5(random()::text), 1, 6)),
  actif         boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists public.profils (
  id          uuid primary key references auth.users on delete cascade,
  ecole_id    uuid references public.ecoles on delete cascade,
  role        text not null check (role in ('admin', 'gerant', 'moniteur', 'candidat')),
  nom         text not null,
  telephone   text not null unique,
  moniteur_id uuid references public.profils on delete set null,
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists profils_ecole on public.profils (ecole_id);
create index if not exists profils_moniteur on public.profils (moniteur_id);

-- Progression complète du candidat (pour la retrouver sur un autre téléphone)
-- + un résumé lisible par le moniteur.
create table if not exists public.progression (
  candidat_id uuid primary key references public.profils on delete cascade,
  data        jsonb not null default '{}',
  pret        int,
  serie_jours int,
  maitrises   int,
  date_examen date,
  updated_at  timestamptz not null default now()
);

-- Résultats des examens blancs et des séries
create table if not exists public.resultats (
  id          bigint generated always as identity primary key,
  client_id   text not null,
  candidat_id uuid not null default auth.uid() references public.profils on delete cascade,
  ecole_id    uuid references public.ecoles on delete cascade,
  moniteur_id uuid references public.profils on delete set null,
  type        text not null check (type in ('exam', 'serie')),
  titre       text not null,
  ok          int not null,
  tot         int not null,
  fautes      jsonb not null default '[]',
  fait_le     timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  unique (candidat_id, client_id)
);
create index if not exists resultats_moniteur on public.resultats (moniteur_id, fait_le desc);
create index if not exists resultats_ecole on public.resultats (ecole_id, fait_le desc);

-- ---------- Fonctions d'aide (lisent le profil de l'utilisateur connecté) ----
create or replace function public.mon_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profils where id = auth.uid() $$;

create or replace function public.mon_ecole() returns uuid
language sql stable security definer set search_path = public as
$$ select ecole_id from profils where id = auth.uid() $$;

create or replace function public.mon_moniteur() returns uuid
language sql stable security definer set search_path = public as
$$ select moniteur_id from profils where id = auth.uid() $$;

-- Vrai si l'utilisateur connecté a le droit de voir ce candidat
create or replace function public.peut_voir(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profils p
    where p.id = c and (
      p.id = auth.uid()
      or (public.mon_role() = 'gerant'   and p.ecole_id = public.mon_ecole())
      or (public.mon_role() = 'moniteur' and p.moniteur_id = auth.uid())
      or public.mon_role() = 'admin'))
$$;

-- ---------- Inscription : crée le profil à partir des infos du formulaire ----
create or replace function public.nouvel_utilisateur() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m   jsonb := coalesce(new.raw_user_meta_data, '{}');
  r   text  := coalesce(m->>'role', 'candidat');
  e   ecoles;
  mid uuid;
begin
  -- Candidat individuel : sans auto-école (il pourra en rejoindre une plus tard)
  if coalesce(trim(m->>'ecole'), '') = '' then
    if r <> 'candidat' then raise exception 'ECOLE_INVALIDE'; end if;
    insert into profils (id, ecole_id, role, nom, telephone)
    values (new.id, null, 'candidat', left(trim(coalesce(m->>'nom', 'Sans nom')), 60), m->>'telephone');
    insert into progression (candidat_id) values (new.id);
    return new;
  end if;
  select * into e from ecoles where code = upper(m->>'ecole');
  if e.id is null or not e.actif then raise exception 'ECOLE_INVALIDE'; end if;
  if r = 'candidat' then
    mid := nullif(m->>'moniteur_id', '')::uuid;
    if mid is not null and not exists (
      select 1 from profils where id = mid and ecole_id = e.id and role in ('moniteur', 'gerant')) then
      raise exception 'MONITEUR_INVALIDE';
    end if;
  elsif r = 'moniteur' then
    if upper(m->>'code_secret') is distinct from e.code_moniteur then raise exception 'CODE_INVALIDE'; end if;
  elsif r = 'gerant' then
    if upper(m->>'code_secret') is distinct from e.code_gerant then raise exception 'CODE_INVALIDE'; end if;
  else
    raise exception 'ROLE_INVALIDE';
  end if;
  insert into profils (id, ecole_id, role, nom, telephone, moniteur_id)
  values (new.id, e.id, r, left(trim(coalesce(m->>'nom', 'Sans nom')), 60), m->>'telephone', mid);
  if r = 'candidat' then insert into progression (candidat_id) values (new.id); end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.nouvel_utilisateur();

-- Infos publiques d'une école (avant l'inscription) : nom et moniteurs
create or replace function public.ecole_info(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('code', e.code, 'nom', e.nom, 'ville', e.ville,
    'moniteurs', coalesce((select json_agg(json_build_object('id', p.id, 'nom', p.nom) order by p.nom)
                           from profils p where p.ecole_id = e.id and p.role in ('moniteur', 'gerant') and p.actif), '[]'))
  from ecoles e where e.code = upper(trim(p_code)) and e.actif
$$;

-- Vérifie un code moniteur / gérant avant l'inscription (renvoie le rôle ou null)
create or replace function public.verifier_code(p_ecole text, p_code text) returns text
language sql stable security definer set search_path = public as $$
  select case when upper(trim(p_code)) = e.code_gerant then 'gerant'
              when upper(trim(p_code)) = e.code_moniteur then 'moniteur' end
  from ecoles e where e.code = upper(trim(p_ecole)) and e.actif
$$;

-- Codes secrets de l'école : réservés au gérant (et à l'admin)
create or replace function public.codes_ecole() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('code', e.code, 'code_moniteur', e.code_moniteur, 'code_gerant', e.code_gerant)
  from ecoles e where e.id = public.mon_ecole() and public.mon_role() in ('gerant', 'admin')
$$;

-- Création d'une école (dans le SQL Editor, ou par un admin connecté)
create or replace function public.creer_ecole(p_code text, p_nom text, p_ville text default null) returns json
language plpgsql security definer set search_path = public as $$
declare e ecoles;
begin
  if auth.uid() is not null and coalesce(public.mon_role(), '') <> 'admin' then raise exception 'INTERDIT'; end if;
  insert into ecoles (code, nom, ville) values (upper(trim(p_code)), trim(p_nom), p_ville) returning * into e;
  return json_build_object('code', e.code, 'nom', e.nom, 'code_gerant', e.code_gerant, 'code_moniteur', e.code_moniteur);
end $$;

-- Résultats : école et moniteur repris du profil (le téléphone ne peut pas tricher)
create or replace function public.avant_resultat() returns trigger
language plpgsql security definer set search_path = public as $$
declare p profils; ecole_ok boolean;
begin
  select * into p from profils where id = new.candidat_id;
  select e.actif into ecole_ok from ecoles e where e.id = p.ecole_id;
  if p.id is null or p.role <> 'candidat' or not p.actif or (p.ecole_id is not null and not coalesce(ecole_ok, false)) then
    raise exception 'COMPTE_INACTIF';
  end if;
  new.ecole_id := p.ecole_id; new.moniteur_id := p.moniteur_id;
  return new;
end $$;
drop trigger if exists avant_resultat on public.resultats;
create trigger avant_resultat before insert on public.resultats
  for each row execute function public.avant_resultat();

-- Changement de moniteur : uniquement un moniteur de la même école.
-- Activer / désactiver un compte : réservé au gérant et à l'admin.
create or replace function public.avant_profil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.actif is distinct from old.actif and auth.uid() is not null
     and coalesce(public.mon_role(), '') not in ('gerant', 'admin') then
    raise exception 'INTERDIT';
  end if;
  if new.moniteur_id is not null and new.moniteur_id is distinct from old.moniteur_id and not exists (
    select 1 from profils where id = new.moniteur_id and ecole_id = new.ecole_id and role in ('moniteur', 'gerant')) then
    raise exception 'MONITEUR_INVALIDE';
  end if;
  return new;
end $$;
drop trigger if exists avant_profil on public.profils;
create trigger avant_profil before update on public.profils
  for each row execute function public.avant_profil();

-- Un candidat (individuel ou non) rejoint une auto-école
create or replace function public.rejoindre_ecole(p_code text, p_moniteur uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare e ecoles;
begin
  if coalesce(public.mon_role(), '') <> 'candidat' then raise exception 'INTERDIT'; end if;
  select * into e from ecoles where code = upper(trim(p_code));
  if e.id is null or not e.actif then raise exception 'ECOLE_INVALIDE'; end if;
  if p_moniteur is not null and not exists (
    select 1 from profils where id = p_moniteur and ecole_id = e.id and role in ('moniteur', 'gerant')) then
    raise exception 'MONITEUR_INVALIDE';
  end if;
  update profils set ecole_id = e.id, moniteur_id = p_moniteur where id = auth.uid();
end $$;
revoke execute on function public.rejoindre_ecole(text, uuid) from anon;

-- Version du schéma (permet à l'appli de vérifier que la base est à jour)
create or replace function public.schema_version() returns int language sql immutable as $$ select 3 $$;
grant execute on function public.schema_version() to anon, authenticated;

-- ---------- Droits ----------------------------------------------------
alter table public.ecoles      enable row level security;
alter table public.profils     enable row level security;
alter table public.progression enable row level security;
alter table public.resultats   enable row level security;

revoke all on public.ecoles, public.profils, public.progression, public.resultats from anon, authenticated;
grant select (id, code, nom, ville, actif, created_at) on public.ecoles to authenticated;
grant select on public.profils, public.progression, public.resultats to authenticated;
grant update (nom, moniteur_id, actif) on public.profils to authenticated;
grant insert, update on public.progression to authenticated;
grant insert (client_id, type, titre, ok, tot, fautes, fait_le) on public.resultats to authenticated;

revoke execute on function public.creer_ecole(text, text, text) from anon;
grant execute on function public.ecole_info(text), public.verifier_code(text, text) to anon, authenticated;

drop policy if exists ecoles_lire on public.ecoles;
create policy ecoles_lire on public.ecoles for select to authenticated
  using (id = public.mon_ecole() or public.mon_role() = 'admin');

drop policy if exists profils_lire on public.profils;
create policy profils_lire on public.profils for select to authenticated
  using (public.peut_voir(id) or id = public.mon_moniteur()
         or (public.mon_role() in ('gerant', 'moniteur') and ecole_id = public.mon_ecole() and role <> 'candidat'));

drop policy if exists profils_modifier on public.profils;
create policy profils_modifier on public.profils for update to authenticated
  using (id = auth.uid() or (public.mon_role() = 'gerant' and ecole_id = public.mon_ecole()))
  with check (ecole_id = public.mon_ecole() or public.mon_role() = 'admin');

drop policy if exists progression_lire on public.progression;
create policy progression_lire on public.progression for select to authenticated
  using (public.peut_voir(candidat_id));

drop policy if exists progression_ecrire on public.progression;
create policy progression_ecrire on public.progression for insert to authenticated
  with check (candidat_id = auth.uid());

drop policy if exists progression_maj on public.progression;
create policy progression_maj on public.progression for update to authenticated
  using (candidat_id = auth.uid()) with check (candidat_id = auth.uid());

drop policy if exists resultats_lire on public.resultats;
create policy resultats_lire on public.resultats for select to authenticated
  using (public.peut_voir(candidat_id));

drop policy if exists resultats_ecrire on public.resultats;
create policy resultats_ecrire on public.resultats for insert to authenticated
  with check (candidat_id = auth.uid());

-- ---------- École de démonstration (pour tester) -----------------------
insert into public.ecoles (code, nom, ville) values ('DEMO', 'Auto-école Démo', 'Ouagadougou')
  on conflict (code) do nothing;
select code, nom, code_gerant, code_moniteur from public.ecoles;
