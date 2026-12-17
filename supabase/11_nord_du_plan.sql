-- ================================================================
-- 11. Le nord sur le plan
-- ================================================================
-- Où se trouve le nord quand on regarde le plan, en degrés dans le sens des
-- aiguilles d'une montre : 0 = en haut, 90 = à droite, 180 = en bas,
-- 270 = à gauche (45, 135… pour les diagonales).
-- Vide (null) tant qu'on ne l'a pas indiqué : le plan n'affiche alors pas de flèche.
-- Les règles d'accès existantes s'appliquent : tout membre du jardin peut le
-- modifier, comme la taille ou le contour du plan.

alter table public.gardens
  add column if not exists plan_north smallint
  check (plan_north between 0 and 359);

comment on column public.gardens.plan_north is
  'Direction du nord sur le plan, en degrés (0 = en haut, sens des aiguilles d''une montre) ; null = non indiquée';
