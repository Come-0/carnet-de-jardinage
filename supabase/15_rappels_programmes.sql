-- =============================================================
-- Carnet de Jardinage : 15, lancer la fonction « rappels » toutes les heures
--
-- À exécuter APRÈS avoir créé la fonction « rappels » et ses secrets
-- (voir LISEZMOI des notifications). Avant de lancer :
--   1. remplace TON-PROJET par l'identifiant de ton projet (celui de ton adresse
--      https://TON-PROJET.supabase.co) ;
--   2. remplace COLLE-ICI-TON-CRON-SECRET par le même mot de passe que le secret
--      CRON_SECRET de la fonction.
-- Le mot de passe est rangé dans le coffre-fort de Supabase (Vault), chiffré :
-- il n'apparaît pas en clair dans la tâche programmée.
--
-- Toutes les heures, Supabase appelle la fonction ; c'est elle qui regarde, pour
-- chaque téléphone, si c'est son heure (10 h par défaut, heure de Paris, en été
-- comme en hiver). Relancer ce script remplace la programmation précédente.
-- =============================================================

-- Les deux extensions nécessaires : pg_cron (les tâches programmées) et pg_net
-- (les appels web depuis la base)
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Le mot de passe, dans le coffre-fort (remplacé s'il existe déjà)
delete from vault.secrets where name = 'rappels_cron_secret';
select vault.create_secret('AsmW6AueNW2bAoJ4Cu8BC_RStGyV5AoF', 'rappels_cron_secret');

-- La programmation : à la minute 0 de chaque heure ('0 * * * *')
select cron.unschedule('carnet-rappels')
  where exists (select 1 from cron.job where jobname = 'carnet-rappels');

select cron.schedule(
  'carnet-rappels',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://ryrfsbbdhayfsdglnmdw.supabase.co/functions/v1/rappels',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'rappels_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Pour vérifier plus tard : les derniers lancements et leur résultat
--   select * from cron.job_run_details order by start_time desc limit 5;
--   select status_code, content from net._http_response order by created desc limit 5;
