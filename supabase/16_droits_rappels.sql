-- =============================================================
-- Carnet de Jardinage : 16, les droits de la fonction « rappels »
--
-- À exécuter après 14_notifications.sql (SQL Editor → New query → coller → Run).
-- Peut être relancé sans risque.
--
-- La fonction travaille avec le rôle de service (service_role) : il passe outre
-- les règles d'accès (RLS), mais il lui faut quand même le droit de lire chaque
-- table. Ce projet ne le donne pas d'office : on accorde le strict nécessaire.
--   - lire : les jardins et leurs membres, les tâches, les plantations, le catalogue ;
--   - les abonnements : lire, noter le jour du dernier rappel, oublier un
--     téléphone désabonné.
-- =============================================================

grant usage on schema public to service_role;

grant select on gardens, garden_members, tasks, plantings, varieties, species to service_role;

grant select, update, delete on push_subscriptions to service_role;
