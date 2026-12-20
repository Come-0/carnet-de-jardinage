-- =============================================================
-- Carnet de Jardinage : 13, tâches répétées et météo
--
-- À exécuter après 12_emplacements_ronds.sql (SQL Editor → New query → coller → Run).
-- Le script peut être relancé sans risque (« if not exists », « drop … if exists »).
--
-- 1. Les tâches : « Engrais toutes les semaines à partir du 1er avril »
-- 2. Les températures que supporte une variété (pour les alertes météo)
-- 3. La position du jardin (pour demander la météo de sa commune)
-- =============================================================


-- -------------------------------------------------------------
-- 1. Les tâches
--
-- Une tâche concerne une plantation (planting_id) ou tout le jardin (null).
-- Elle commence le starts_on, revient tous les every_days jours (null : une
-- seule fois), et s'arrête après ends_on (null : sans fin).
-- last_done_on : la dernière fois qu'elle a été faite. La prochaine fois se
-- calcule dans l'appli : starts_on la première fois, puis last_done_on + every_days.
-- journal_kind : le type de note ajoutée au journal de la plante quand on coche
-- « Fait » (par exemple 'feeding' pour un engrais).
-- -------------------------------------------------------------
create table if not exists tasks (
  id           uuid primary key default gen_random_uuid(),
  garden_id    uuid not null references gardens (id) on delete cascade,
  planting_id  uuid references plantings (id) on delete cascade,
  title        text not null check (btrim(title) <> ''),
  journal_kind text not null default 'other' check (journal_kind in (
                 'note', 'watering', 'feeding', 'treatment', 'pest_disease',
                 'pruning', 'transplant', 'other'
               )),
  starts_on    date not null default current_date,
  every_days   integer check (every_days between 1 and 366),
  ends_on      date,
  last_done_on date,
  notes        text,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);

-- Les tâches d'un jardin se lisent souvent ensemble : un index accélère la recherche
create index if not exists tasks_garden_idx on tasks (garden_id);

grant select, insert, update, delete on tasks to authenticated;
alter table tasks enable row level security;

-- Réservées aux membres du jardin. Une tâche d'une plantation doit viser une
-- plantation du MÊME jardin (on ne rattache pas une tâche au jardin d'un autre).
drop policy if exists tasks_members on tasks;
create policy tasks_members on tasks
  for all to authenticated
  using (is_garden_member(garden_id))
  with check (
    is_garden_member(garden_id)
    and (planting_id is null
         or exists (select 1 from plantings p
                     where p.id = planting_id and p.garden_id = tasks.garden_id))
  );


-- -------------------------------------------------------------
-- 2. Les températures supportées par une variété (en °C, facultatives)
--
-- min_temp_c : en dessous, la plante souffre (gel) ; max_temp_c : au-dessus,
-- elle souffre de la chaleur. L'appli compare aux prévisions des 7 jours.
-- -------------------------------------------------------------
alter table varieties
  add column if not exists min_temp_c numeric check (min_temp_c between -60 and 60),
  add column if not exists max_temp_c numeric check (max_temp_c between -60 and 70);

comment on column varieties.min_temp_c is 'Température minimale supportée (°C), pour les alertes de gel';
comment on column varieties.max_temp_c is 'Température maximale supportée (°C), pour les alertes de chaleur';


-- -------------------------------------------------------------
-- 3. La position du jardin
--
-- Trouvée une fois à partir de la commune (champ town), puis gardée ici :
-- inutile de la rechercher à chaque ouverture. Remise à zéro quand la commune change.
-- -------------------------------------------------------------
alter table gardens
  add column if not exists latitude  double precision check (latitude between -90 and 90),
  add column if not exists longitude double precision check (longitude between -180 and 180);

create or replace function reset_garden_position()
returns trigger
language plpgsql set search_path = public
as $$
begin
  -- La commune a changé, mais pas la position : l'ancienne position ne vaut plus
  if new.town is distinct from old.town
     and new.latitude is not distinct from old.latitude then
    new.latitude := null;
    new.longitude := null;
  end if;
  return new;
end;
$$;

drop trigger if exists reset_garden_position on gardens;
create trigger reset_garden_position
  before update on gardens
  for each row execute function reset_garden_position();
