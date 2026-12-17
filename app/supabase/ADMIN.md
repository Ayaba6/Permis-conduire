# Administration des auto-écoles

Toutes ces commandes se lancent dans **Supabase › SQL Editor › New query › Run**.

## Ajouter une auto-école

```sql
select creer_ecole('SAHEL', 'Auto-école du Sahel', 'Ouagadougou');
```

- Le code (ici `SAHEL`) fait 3 à 12 lettres ou chiffres, sans espace.
- Le résultat affiche le **code gérant** et le **code moniteur** de l'école.

Ensuite, envoie au gérant :

- l'espace moniteur : `https://permis-conduire.vercel.app/moniteur` ;
- le code de l'école et son **code gérant**.

Le gérant crée son compte, puis donne lui-même le code moniteur à ses moniteurs et le lien d'inscription à ses élèves.

## Voir les écoles et leurs codes

```sql
select code, nom, ville, actif, code_gerant, code_moniteur,
       (select count(*) from profils p where p.ecole_id = e.id and p.role = 'candidat') as eleves
from ecoles e order by nom;
```

## Suspendre ou réactiver une école (abonnement)

```sql
update ecoles set actif = false where code = 'SAHEL';  -- suspendre
update ecoles set actif = true  where code = 'SAHEL';  -- réactiver
```

Une fois l'école suspendue, ses élèves voient « Accès suspendu » à la prochaine connexion à internet. Ils ne peuvent plus envoyer de résultats.

## Changer un code secret (s'il a circulé)

```sql
update ecoles set code_moniteur = upper(substr(md5(random()::text), 1, 6)) where code = 'SAHEL'
returning code_moniteur;
```

## Code PIN oublié par un élève

```sql
-- 1. Trouver l'élève
select id, nom, telephone from profils where telephone like '%70123456%';
```

Ensuite, dans **Authentication › Users**, cherche `22670123456@tel.code-route.app`, puis clique **Delete user**. L'élève se réinscrit avec le même numéro, depuis son téléphone. Sa progression est conservée, car elle est aussi gardée sur son téléphone. En revanche, les résultats déjà envoyés à son moniteur sont effacés.

## Supprimer les comptes de test

```sql
delete from auth.users where email like '22699000%@tel.code-route.app';
```

## Mettre à jour la base

Quand `schema.sql` change, relance-le en entier : il ne supprime aucune donnée. Pour vérifier la version de la base :

```sql
select schema_version();
```
