-- ================================================================
-- 12. Emplacements ronds
-- ================================================================
-- Un emplacement (pot, bac, carré…) peut être rectangulaire ou rond.
-- - rectangulaire : largeur et longueur dans width_cm et length_cm ;
-- - rond : is_round = true, et le DIAMÈTRE dans width_cm (le formulaire
--   demande le rayon et le double), length_cm vide.
-- Sur le plan, l'emplacement peut alors être posé directement à sa taille.

alter table public.locations
  add column if not exists is_round boolean not null default false;

comment on column public.locations.is_round is
  'Emplacement rond : son diamètre est dans width_cm (length_cm vide)';

-- Rattrapage : jusqu'ici, un pot rond s'écrivait « diamètre seul, longueur vide ».
-- Ces pots-là deviennent ronds.
update public.locations
set is_round = true
where kind = 'pot'
  and width_cm is not null
  and length_cm is null;
