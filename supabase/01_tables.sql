-- =============================================================
-- Carnet de Jardinage : 01, les tables
--
-- À exécuter une seule fois dans Supabase :
-- SQL Editor → New query → coller ce fichier → Run.
--
-- Chaque table correspond à un type de fiche du modèle de données.
-- Noms en anglais (convention du projet), explications en français.
--
-- Rappels de vocabulaire :
--   primary key  : identifiant unique de chaque ligne
--   references   : lien vers une ligne d'une autre table ; la base
--                  refuse un lien vers une ligne qui n'existe pas
--   not null     : champ obligatoire
--   default      : valeur mise automatiquement si on n'en donne pas
--   check        : condition que la valeur doit respecter
--   on delete cascade : si la ligne liée est supprimée, celle-ci aussi
--
-- Protection de l'historique : une zone, un emplacement ou une variété
-- qui apparaissent dans l'historique (déplacements, plantations) ne
-- peuvent pas être supprimés seuls. « deferrable initially deferred »
-- fait cette vérification à la fin de l'opération, ce qui permet quand
-- même de supprimer un jardin entier d'un coup.
-- =============================================================


-- -------------------------------------------------------------
-- Jardins
-- -------------------------------------------------------------
create table gardens (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  town          text,                                       -- commune (servira pour la météo)
  plan_width_m  numeric check (plan_width_m > 0),           -- largeur du plan en mètres (v1.5)
  plan_length_m numeric check (plan_length_m > 0),          -- longueur du plan en mètres (v1.5)
  created_by    uuid default auth.uid()                     -- auth.uid() = l'utilisateur connecté
                references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);


-- -------------------------------------------------------------
-- Membres d'un jardin : qui y a accès, et avec quel rôle
-- -------------------------------------------------------------
create table garden_members (
  garden_id  uuid not null references gardens (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'member'
             check (role in ('owner', 'member')),         -- propriétaire ou simple membre
  created_at timestamptz not null default now(),
  primary key (garden_id, user_id)                         -- on n'est membre qu'une fois d'un jardin
);


-- -------------------------------------------------------------
-- Zones : grandes parties du jardin, avec leur exposition
-- -------------------------------------------------------------
create table zones (
  id         uuid primary key default gen_random_uuid(),
  garden_id  uuid not null references gardens (id) on delete cascade,
  name       text not null,
  exposure   text check (exposure in (
               'sun',          -- plein soleil
               'part_shade',   -- mi-ombre
               'shade',        -- ombre
               'indoor'        -- intérieur (hivernage)
             )),
  shape      jsonb,                                        -- forme sur le plan (v1.5), vide pour l'instant
  created_at timestamptz not null default now()
);


-- -------------------------------------------------------------
-- Emplacements : là où l'on plante (pleine terre, carré, pot)
-- -------------------------------------------------------------
create table locations (
  id         uuid primary key default gen_random_uuid(),
  garden_id  uuid not null references gardens (id) on delete cascade,
  zone_id    uuid references zones (id) on delete set null, -- zone actuelle
  name       text not null,
  kind       text not null default 'ground' check (kind in (
               'ground',       -- pleine terre
               'raised_bed',   -- carré ou bac surélevé
               'pot',          -- pot ou jardinière
               'other'
             )),
  substrate  text,                                         -- ex. terreau, terre du jardin
  is_mobile  boolean not null default false,               -- un pot qu'on peut déplacer
  shape      jsonb,                                        -- forme sur le plan (v1.5)
  created_at timestamptz not null default now()
);


-- -------------------------------------------------------------
-- Déplacements : historique des zones d'un emplacement mobile
-- -------------------------------------------------------------
create table moves (
  id            uuid primary key default gen_random_uuid(),
  location_id   uuid not null references locations (id) on delete cascade,
  zone_id       uuid not null references zones (id)        -- zone d'arrivée
                deferrable initially deferred,             -- vérifié en fin d'opération (voir plus bas)
  moved_on      date not null default current_date,
  plan_position jsonb,                                     -- nouvelle position sur le plan (v1.5)
  created_at    timestamptz not null default now()
);


-- -------------------------------------------------------------
-- Espèces : rattachées au compte, pas au jardin
-- -------------------------------------------------------------
create table species (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  name       text not null,                                -- ex. Tomate
  category   text,                                         -- texte libre : légume, aromatique, fleur…
  created_at timestamptz not null default now(),
  unique (owner_id, name)                                  -- pas deux « Tomate » dans un même catalogue
);


-- -------------------------------------------------------------
-- Variétés : une espèce en a plusieurs
-- -------------------------------------------------------------
create table varieties (
  id         uuid primary key default gen_random_uuid(),
  species_id uuid not null references species (id) on delete cascade,
  name       text not null,                                -- ex. Cœur de bœuf
  notes      text,
  created_at timestamptz not null default now(),
  unique (species_id, name)
);


-- -------------------------------------------------------------
-- Plantations : une variété, dans un emplacement, à une date
-- C'est la « manip » du cahier : conditions de départ, puis bilan.
-- -------------------------------------------------------------
create table plantings (
  id          uuid primary key default gen_random_uuid(),
  garden_id   uuid not null references gardens (id) on delete cascade,
  location_id uuid not null references locations (id)      -- pas de cascade : on garde l'historique
              deferrable initially deferred,
  variety_id  uuid not null references varieties (id)
              deferrable initially deferred,

  -- Conditions de départ
  status      text not null default 'active' check (status in (
                'planned',     -- prévue
                'active',      -- en place
                'finished',    -- cycle terminé normalement
                'dead'         -- morte
              )),
  planted_on  date not null,                               -- date de plantation (ou date prévue)
  origin      text check (origin in (
                'home_sown',     -- semis en godet
                'direct_sown',   -- semis en place
                'bought_plant',  -- plant acheté
                'cutting',       -- bouture
                'division',      -- division
                'bulb',          -- bulbe ou tubercule
                'gift',          -- don
                'other'
              )),
  plant_count integer check (plant_count > 0),             -- nombre de pieds
  shape       jsonb,                                       -- partie de l'emplacement occupée (v1.5)

  -- Bilan
  ended_on    date,
  end_cause   text,                                        -- cause probable de fin
  rating      smallint check (rating between 1 and 5),     -- note sur 5
  redo        boolean,                                     -- à refaire ?
  review      text,                                        -- commentaire de bilan

  created_at  timestamptz not null default now(),
  check (ended_on is null or ended_on >= planted_on)       -- on ne finit pas avant d'avoir commencé
);


-- -------------------------------------------------------------
-- Journal : ce qui se passe pendant la vie d'une plantation
-- -------------------------------------------------------------
create table journal_entries (
  id          uuid primary key default gen_random_uuid(),
  planting_id uuid not null references plantings (id) on delete cascade,
  entry_on    date not null default current_date,
  kind        text not null default 'note' check (kind in (
                'note',          -- note libre
                'watering',      -- arrosage
                'feeding',       -- apport (compost, engrais)
                'treatment',     -- traitement
                'pest_disease',  -- maladie ou ravageur observé
                'pruning',       -- taille
                'transplant',    -- repiquage
                'other'
              )),
  body        text,
  created_by  uuid default auth.uid()                       -- qui a écrit l'entrée
              references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);


-- -------------------------------------------------------------
-- Récoltes
-- -------------------------------------------------------------
create table harvests (
  id           uuid primary key default gen_random_uuid(),
  planting_id  uuid not null references plantings (id) on delete cascade,
  harvested_on date not null default current_date,
  quantity     numeric check (quantity > 0),
  unit         text,                                       -- saisie libre : g, kg, pièces, bottes…
  quality      smallint check (quality between 1 and 5),   -- qualité, facultative
  note         text,
  created_at   timestamptz not null default now()
);
