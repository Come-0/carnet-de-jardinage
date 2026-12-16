-- =============================================================
-- Carnet de Jardinage : 08, améliorations
--
-- À exécuter après 07_contour.sql (SQL Editor → New query → coller → Run).
--
-- 1. Dimensions facultatives des emplacements
-- 2. Lien vers une page de conseils pour chaque variété
-- 3. Fin des espèces « en double » : la variété « Commune » disparaît
--    quand on ajoute une vraie variété, si aucune plantation ne l'utilise
-- =============================================================


-- -------------------------------------------------------------
-- 1. Dimensions des emplacements, en centimètres (facultatives).
--    Pour un pot rond : le diamètre dans width_cm, length_cm vide.
--    check (… > 0) refuse une dimension nulle ou négative.
-- -------------------------------------------------------------
alter table locations
  add column width_cm  numeric check (width_cm > 0),
  add column length_cm numeric check (length_cm > 0);


-- -------------------------------------------------------------
-- 2. Un lien par variété, vers un site de conseils de culture
-- -------------------------------------------------------------
alter table varieties add column link text;


-- -------------------------------------------------------------
-- 3. La variété « Commune »
--
-- Chaque nouvelle espèce reçoit une variété « Commune » (05_finitions.sql),
-- pour pouvoir planter sans connaître la variété. Mais si l'on ajoute
-- ensuite la vraie variété, l'espèce apparaît deux fois dans les listes :
-- « Tomate · Commune » et « Tomate · Cœur de bœuf ».
--
-- Ces deux déclencheurs suppriment la « Commune » devenue inutile :
-- seulement si l'espèce a une autre variété ET si aucune plantation
-- n'utilise la « Commune » (sinon on perdrait l'historique).
--
-- security definer : la vérification « aucune plantation » doit voir
-- TOUTES les plantations, y compris celles des jardins dont on n'est pas
-- membre, sinon la suppression pourrait échouer. La suppression ne touche
-- que la « Commune » de l'espèce concernée.
-- -------------------------------------------------------------

-- a) Quand on ajoute une vraie variété à une espèce
create function remove_unused_commune_on_new_variety()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.varieties v
  where v.species_id = new.species_id      -- même espèce que la nouvelle variété
    and v.name = 'Commune'
    and v.id <> new.id
    and not exists (select 1 from public.plantings p where p.variety_id = v.id);
  return new;
end;
$$;

create trigger on_variety_created
  after insert on varieties
  for each row
  when (new.name <> 'Commune')             -- ajouter « Commune » à la main ne supprime rien
  execute function remove_unused_commune_on_new_variety();

-- b) Quand une plantation passe de « Commune » à une autre variété
create function remove_unused_commune_on_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.varieties v
  where v.id = old.variety_id               -- l'ancienne variété de la plantation
    and v.name = 'Commune'
    and exists (select 1 from public.varieties o where o.species_id = v.species_id and o.id <> v.id)
    and not exists (select 1 from public.plantings p where p.variety_id = v.id);
  return new;
end;
$$;

create trigger on_planting_variety_changed
  after update of variety_id on plantings
  for each row
  when (old.variety_id is distinct from new.variety_id)
  execute function remove_unused_commune_on_change();

-- c) Rattrapage : les « Commune » déjà en double aujourd'hui
delete from varieties v
where v.name = 'Commune'
  and exists (select 1 from varieties o where o.species_id = v.species_id and o.id <> v.id)
  and not exists (select 1 from plantings p where p.variety_id = v.id);
