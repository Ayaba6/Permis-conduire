-- Correctif n° 3 : candidats individuels (sans auto-école) et « rejoindre une auto-école ».
-- À coller dans Supabase › SQL Editor › New query (onglet vide) › Run. Doit afficher version = 3.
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

select public.schema_version() as version;
