-- =============================================================
-- Carnet de Jardinage : 14, notifications (rappels du matin)
--
-- À exécuter après 13_taches_meteo.sql (SQL Editor → New query → coller → Run).
-- Le script peut être relancé sans risque.
--
-- Chaque téléphone (ou navigateur) qui accepte les notifications reçoit une
-- « adresse d'abonnement » unique, fournie par Google ou Mozilla. On la range ici :
-- le programme du matin (la fonction « rappels ») envoie le message à cette adresse.
-- =============================================================

create table if not exists push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique,         -- l'adresse d'abonnement du navigateur
  p256dh      text not null,                -- la clé publique du navigateur (pour chiffrer)
  auth        text not null,                -- le secret partagé avec le navigateur
  notify_hour smallint not null default 10 check (notify_hour between 0 and 23), -- l'heure du rappel
  time_zone   text not null default 'Europe/Paris', -- le fuseau horaire de cette heure
  device      text,                         -- un nom pour s'y retrouver (« Firefox Android »)
  last_sent_on date,                        -- le dernier jour où un rappel est parti
  created_at  timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

grant select, insert, update, delete on push_subscriptions to authenticated;
-- (les droits de la fonction « rappels », qui travaille avec service_role : voir 16_droits_rappels.sql)
alter table push_subscriptions enable row level security;

-- Chacun ne voit et ne gère que ses propres téléphones
drop policy if exists push_subscriptions_own on push_subscriptions;
create policy push_subscriptions_own on push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
