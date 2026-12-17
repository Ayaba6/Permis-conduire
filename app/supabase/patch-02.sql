-- Correctif n° 2 : un compte désactivé ne peut plus envoyer de résultats ni se réactiver seul.
-- À coller dans Supabase › SQL Editor › New query › Run.
-- Résultats : école et moniteur repris du profil (le téléphone ne peut pas tricher)
create or replace function public.avant_resultat() returns trigger
language plpgsql security definer set search_path = public as $$
declare p profils; ecole_ok boolean;
begin
  select * into p from profils where id = new.candidat_id;
  select e.actif into ecole_ok from ecoles e where e.id = p.ecole_id;
  if p.id is null or p.role <> 'candidat' or not p.actif or not coalesce(ecole_ok, false) then raise exception 'COMPTE_INACTIF'; end if;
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

-- Version du schéma (permet à l'appli de vérifier que la base est à jour)
create or replace function public.schema_version() returns int language sql immutable as $$ select 2 $$;
grant execute on function public.schema_version() to anon, authenticated;
select public.schema_version() as version;
