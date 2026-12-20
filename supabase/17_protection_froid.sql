-- =============================================================
-- Carnet de Jardinage : 17, protéger une plante du froid
--
-- À exécuter avant de mettre en ligne la nouvelle version
-- (SQL Editor → New query → coller → Run). Peut être relancé sans risque.
--
-- Quand une plante est protégée (voile d'hivernage, pot rentré à l'abri,
-- paillage…), les alertes de gel ne la signalent plus jusqu'à la date indiquée :
-- pas de notification chaque matin pendant deux semaines de froid.
-- =============================================================

alter table plantings
  add column if not exists protected_until date,   -- jusqu'à quand (null : pas protégée)
  add column if not exists protection text          -- comment : « voile d'hivernage »…
    check (protection is null or btrim(protection) <> '');

comment on column plantings.protected_until is 'Protégée du froid jusqu''à cette date : plus d''alerte de gel pour elle';
comment on column plantings.protection is 'Comment elle est protégée (voile d''hivernage, rentrée à l''abri…)';
