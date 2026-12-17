-- =============================================================
-- Carnet de Jardinage : 10, la pleine terre automatique
--
-- À exécuter après 09_catalogue_graines.sql (SQL Editor → New query → coller → Run).
--
-- Chaque jardin a sa « pleine terre de tout le jardin » (09_catalogue_graines.sql) :
-- toucher le terrain nu sur le plan y plante directement.
-- 1. Un nouveau jardin la reçoit tout seul.
-- 2. Les jardins existants qui n'en ont pas encore la reçoivent maintenant :
--    s'il existe UN emplacement de pleine terre nommé « … pleine terre … », il
--    devient la pleine terre du jardin (ses plantations gardent leur place) ;
--    sinon, on en crée une nouvelle, nommée « Pleine terre ».
-- =============================================================


-- -------------------------------------------------------------
-- 1. À la création d'un jardin
--    security definer : le déclencheur peut s'exécuter avant que le créateur
--    soit inscrit comme membre (les règles d'accès refuseraient l'ajout).
--    Il n'ajoute rien d'autre qu'un emplacement au jardin qu'on vient de créer.
-- -------------------------------------------------------------
create function add_garden_ground()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.locations (garden_id, name, kind, covers_garden)
  values (new.id, 'Pleine terre', 'ground', true);
  return new;
end;
$$;

create trigger add_garden_ground
  after insert on gardens
  for each row execute function add_garden_ground();


-- -------------------------------------------------------------
-- 2. Rattrapage des jardins existants
--    `do $$ … $$` exécute un petit programme une seule fois, sans créer de fonction.
-- -------------------------------------------------------------
do $$
declare
  garden record;
  candidates uuid[];
begin
  for garden in
    select g.id from gardens g
     where not exists (select 1 from locations l where l.garden_id = g.id and l.covers_garden)
  loop
    -- Les emplacements de pleine terre qui s'appellent « … pleine terre … »
    -- (ilike : sans tenir compte des majuscules)
    select array_agg(l.id) into candidates
      from locations l
     where l.garden_id = garden.id and l.kind = 'ground' and l.name ilike '%pleine terre%';

    if coalesce(array_length(candidates, 1), 0) = 1 then
      perform make_garden_ground(candidates[1]);
    else
      insert into locations (garden_id, name, kind, covers_garden)
      values (garden.id, 'Pleine terre', 'ground', true);
    end if;
  end loop;
end;
$$;
