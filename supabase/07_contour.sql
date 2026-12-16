-- =============================================================
-- Carnet de Jardinage : 07, le contour du jardin
--
-- À exécuter après 06_photos.sql (SQL Editor → New query → coller → Run).
--
-- Un jardin n'est pas toujours rectangulaire (en L, par exemple).
-- Son contour est rangé comme une liste de points, en mètres :
--     [{"x": 0, "y": 0}, {"x": 12, "y": 0}, {"x": 12, "y": 4}, …]
-- Les points se suivent dans l'ordre du tracé ; le dernier se relie au premier.
-- Vide (null) : le jardin est le rectangle plan_width_m × plan_length_m.
--
-- Rien à changer dans les règles d'accès : la règle gardens_edit
-- (02_access_rules.sql) laisse déjà les membres modifier leur jardin.
-- =============================================================

alter table gardens add column plan_outline jsonb;
