-- =============================================================
-- Carnet de Jardinage : 04, le déplacement des pots
--
-- À exécuter après 03_members.sql, de la même façon
-- (SQL Editor → New query → coller → Run).
--
-- Déplacer un pot demande deux écritures :
--   1. ajouter une ligne dans moves (l'historique) ;
--   2. mettre à jour la zone actuelle dans locations.
-- Les faire dans une seule fonction garantit qu'elles réussissent
-- ou échouent ensemble : jamais l'une sans l'autre.
--
-- « security invoker » : la fonction s'exécute avec les droits de
-- la personne qui l'appelle. Les règles d'accès (RLS) s'appliquent
-- donc normalement : on ne déplace que les pots de ses jardins.
-- =============================================================

create function move_location(
  target_location uuid,
  new_zone uuid,
  move_date date default current_date
)
returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  -- 1. La zone doit appartenir au même jardin que l'emplacement
  --    (et les deux doivent être visibles par la personne connectée)
  if not exists (
    select 1
    from public.locations l
    join public.zones z on z.garden_id = l.garden_id
    where l.id = target_location
      and z.id = new_zone
  ) then
    raise exception 'Emplacement ou zone introuvable dans ce jardin.';
  end if;

  -- 2. Ajouter le déplacement à l'historique
  insert into public.moves (location_id, zone_id, moved_on)
  values (target_location, new_zone, move_date);

  -- 3. La zone actuelle est celle du déplacement le plus récent.
  --    (Si l'on enregistre après coup un déplacement ancien, la zone
  --    actuelle ne change donc pas.)
  update public.locations
  set zone_id = (
    select m.zone_id
    from public.moves m
    where m.location_id = target_location
    order by m.moved_on desc, m.created_at desc
    limit 1
  )
  where id = target_location;
end;
$$;

-- Droits : seuls les utilisateurs connectés peuvent l'appeler
revoke execute on function move_location(uuid, uuid, date) from public, anon;
grant execute on function move_location(uuid, uuid, date) to authenticated;
