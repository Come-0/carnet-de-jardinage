-- =============================================================
-- Carnet de Jardinage : 18, rappel d'arrosage par temps chaud et sec
--
-- À exécuter avant de mettre en ligne la nouvelle version
-- (SQL Editor → New query → coller → Run). Peut être relancé sans risque.
--
-- Réglage par jardin (Réglages du jardin) : après `watering_days` jours de suite
-- sans pluie et à au moins `watering_min_temp` °C, un rappel d'arrosage s'affiche
-- (et part dans la notification du matin). Dès qu'un membre touche « J'ai
-- arrosé », le rappel tombe pour tout le monde : on repart de zéro.
-- =============================================================

alter table gardens
  add column if not exists watering_alert    boolean  not null default false,  -- le rappel est-il activé ?
  add column if not exists watering_days     smallint not null default 3
    check (watering_days between 1 and 14),                                     -- combien de jours de suite
  add column if not exists watering_min_temp numeric  not null default 25
    check (watering_min_temp between 10 and 45),                                -- à partir de quelle température
  add column if not exists last_watered_on   date,                              -- le dernier arrosage signalé
  add column if not exists last_watered_by   uuid references auth.users (id) on delete set null;

comment on column gardens.watering_alert is 'Rappel d''arrosage par temps chaud et sec';
comment on column gardens.last_watered_on is 'Dernier arrosage du jardin signalé par un membre (« J''ai arrosé »)';
