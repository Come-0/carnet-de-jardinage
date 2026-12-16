-- =============================================================
-- Carnet de Jardinage : 09, catalogue enrichi, sol du jardin, graines
--
-- À exécuter après 08_ameliorations.sql (SQL Editor → New query → coller → Run).
--
-- 1. Espèces : usages (tags), taille, vivace ; les catégories deviennent des tags
-- 2. Noms propres : majuscule au début, sans espaces autour
-- 3. Variétés : exposition conseillée, toxicité
-- 4. Le « sol du jardin » : un emplacement de pleine terre qui couvre tout le reste
-- 5. Les graines
-- =============================================================


-- -------------------------------------------------------------
-- 1. Espèces : usages, taille, vivace
--
-- tags text[] : une LISTE de textes dans une seule case (« aromatique »,
-- « médicinal »…). Une espèce peut en avoir plusieurs.
-- size_range : une fourchette de taille adulte, codée :
--   xs < 30 cm · s 30–60 cm · m 60 cm–1 m · l 1–2 m · xl 2–5 m · xxl > 5 m
-- La colonne category reste pour l'instant (l'ancienne version de l'appli la lit
-- encore pendant la mise en ligne), mais elle n'est plus utilisée.
-- -------------------------------------------------------------
alter table species
  add column tags       text[]  not null default '{}',
  add column size_range text    check (size_range in ('xs', 's', 'm', 'l', 'xl', 'xxl')),
  add column perennial  boolean not null default false;


-- -------------------------------------------------------------
-- 2. Des noms propres
--
-- capitalize_first(' romarin ') → 'Romarin' : sans espaces autour, première
-- lettre en majuscule, le reste tel quel (« Acer palmatum 'Garnet' » garde
-- ses majuscules).
-- -------------------------------------------------------------
create function capitalize_first(value text)
returns text
language sql immutable
as $$
  select upper(left(btrim(value), 1)) || substr(btrim(value), 2)
$$;

-- Avant chaque enregistrement d'une espèce : nom propre, et tags rangés
-- (sans doublons, sans vides, majuscule au début, par ordre alphabétique).
-- Le nom n'est retouché que s'il change, pour ne pas gêner les autres mises à jour.
create function tidy_species()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.name is distinct from old.name then
    new.name := capitalize_first(new.name);
  end if;
  new.tags := coalesce(
    (select array_agg(tag order by tag)
       from (select distinct capitalize_first(t) as tag
               from unnest(new.tags) as t
              where btrim(t) <> '') as cleaned),
    '{}');
  return new;
end;
$$;

create trigger tidy_species
  before insert or update on species
  for each row execute function tidy_species();

-- La même chose pour le nom d'une variété
create function tidy_variety()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.name is distinct from old.name then
    new.name := capitalize_first(new.name);
  end if;
  return new;
end;
$$;

create trigger tidy_variety
  before insert or update on varieties
  for each row execute function tidy_variety();


-- -------------------------------------------------------------
-- 3. Variétés : exposition conseillée et toxicité (facultatives)
--
-- exposure : sun (plein soleil) · sun_part (soleil à mi-ombre) ·
--   part_shade (mi-ombre) · part_shade_shade (mi-ombre à ombre) · shade (ombre)
-- toxicity : none (non toxique) · irritant (irritante au contact) ·
--   toxic (toxique si avalée) · very_toxic (très toxique)
-- toxicity_notes : en clair, pour qui et quelle partie (« baies, chats… »)
-- -------------------------------------------------------------
alter table varieties
  add column exposure text check (exposure in ('sun', 'sun_part', 'part_shade', 'part_shade_shade', 'shade')),
  add column toxicity text check (toxicity in ('none', 'irritant', 'toxic', 'very_toxic')),
  add column toxicity_notes text;


-- -------------------------------------------------------------
-- 4. Le sol du jardin
--
-- Un emplacement de pleine terre peut « couvrir tout le jardin » : sur le plan,
-- c'est le terrain lui-même, partout où il n'y a ni bac ni pot. Il n'a donc pas
-- de forme à lui, et les plantations qu'il contient sont placées par rapport au
-- coin du jardin (0, 0). Un seul par jardin (l'index unique partiel ci-dessous).
-- -------------------------------------------------------------
alter table locations add column covers_garden boolean not null default false;
create unique index one_ground_per_garden on locations (garden_id) where covers_garden;

-- Décale une forme (rectangle, cercle ou polygone) de (dx, dy)
create function shift_shape(shape jsonb, dx numeric, dy numeric)
returns jsonb
language sql immutable
as $$
  select case
    when shape is null then null
    when shape->>'type' = 'polygon' then jsonb_build_object(
      'type', 'polygon',
      'points', (select jsonb_agg(jsonb_build_object('x', (p->>'x')::numeric + dx,
                                                     'y', (p->>'y')::numeric + dy) order by i)
                   from jsonb_array_elements(shape->'points') with ordinality as e(p, i)))
    else shape || jsonb_build_object('x', (shape->>'x')::numeric + dx,
                                     'y', (shape->>'y')::numeric + dy)
  end
$$;

-- Fait d'un emplacement le sol du jardin. Ses plantations restent exactement
-- où elles sont sur le plan : leur position était comptée depuis le coin de
-- l'ancienne forme, elle l'est désormais depuis le coin du jardin.
-- security invoker : les règles d'accès habituelles s'appliquent (membres du jardin).
create function make_garden_ground(target_location uuid)
returns void
language plpgsql security invoker set search_path = public
as $$
declare
  target record;
  origin_x numeric := 0;
  origin_y numeric := 0;
begin
  select id, garden_id, shape into target from locations where id = target_location;
  if not found then
    raise exception 'Emplacement introuvable.';
  end if;

  -- Le coin haut-gauche de l'ancienne forme
  if target.shape is not null then
    if target.shape->>'type' = 'circle' then
      origin_x := (target.shape->>'x')::numeric - (target.shape->>'r')::numeric;
      origin_y := (target.shape->>'y')::numeric - (target.shape->>'r')::numeric;
    elsif target.shape->>'type' = 'polygon' then
      select min((p->>'x')::numeric), min((p->>'y')::numeric) into origin_x, origin_y
        from jsonb_array_elements(target.shape->'points') as p;
    else
      origin_x := (target.shape->>'x')::numeric;
      origin_y := (target.shape->>'y')::numeric;
    end if;
  end if;

  update plantings
     set shape = shift_shape(shape, origin_x, origin_y)
   where location_id = target.id and shape is not null;

  -- Un seul sol par jardin : l'ancien, s'il y en a un, redevient un emplacement ordinaire
  update locations set covers_garden = false
   where garden_id = target.garden_id and covers_garden and id <> target.id;

  update locations set covers_garden = true, kind = 'ground', shape = null
   where id = target.id;
end;
$$;

grant execute on function make_garden_ground(uuid) to authenticated;


-- -------------------------------------------------------------
-- 5. Les graines
--
-- Comme le catalogue, elles appartiennent à un compte (owner_id) ; les personnes
-- avec qui on partage un jardin peuvent les voir.
-- sow_from / sow_to : mois de semis, de 1 (janvier) à 12 ; « de septembre à
-- février » est permis (sow_from > sow_to).
-- sow_method : direct (en place, pleine terre) · pots (en godets, terrine) ·
-- indoor (sous abri, au chaud).
-- used_up : sachet épuisé (on le garde pour l'historique).
-- -------------------------------------------------------------
create table seeds (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  variety_id  uuid not null references varieties (id) on delete cascade,
  quantity    text,
  source      text,
  acquired_on date,
  best_before date,
  sow_from    smallint check (sow_from between 1 and 12),
  sow_to      smallint check (sow_to between 1 and 12),
  sow_method  text check (sow_method in ('direct', 'pots', 'indoor')),
  notes       text,
  used_up     boolean not null default false,
  created_at  timestamptz not null default now()
);

grant select, insert, update, delete on seeds to authenticated;
alter table seeds enable row level security;

create policy seeds_owner on seeds
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy seeds_shared_read on seeds
  for select to authenticated
  using (shares_a_garden_with(owner_id));


-- -------------------------------------------------------------
-- 6. Renommer ou supprimer un tag dans tout mon catalogue
--    (tidy_species range ensuite : deux tags devenus identiques n'en font qu'un)
-- -------------------------------------------------------------
create function rename_tag(old_name text, new_name text)
returns void
language sql security invoker set search_path = public
as $$
  update species set tags = array_replace(tags, old_name, new_name)
   where owner_id = auth.uid() and old_name = any(tags);
$$;

create function delete_tag(tag_name text)
returns void
language sql security invoker set search_path = public
as $$
  update species set tags = array_remove(tags, tag_name)
   where owner_id = auth.uid() and tag_name = any(tags);
$$;

grant execute on function rename_tag(text, text) to authenticated;
grant execute on function delete_tag(text) to authenticated;


-- -------------------------------------------------------------
-- 7. Rattrapage des données existantes
-- -------------------------------------------------------------
-- Les catégories deviennent des tags : « Ornementale, médicinal » → deux tags
update species
   set tags = string_to_array(category, ',')
 where category is not null and btrim(category) <> '';

-- Les noms : majuscule au début, sans espaces autour. On saute un nom qui
-- deviendrait identique à un autre du même catalogue (il resterait tel quel).
update species s
   set name = capitalize_first(s.name)
 where s.name <> capitalize_first(s.name)
   and not exists (select 1 from species o
                    where o.owner_id = s.owner_id and o.id <> s.id
                      and (o.name = capitalize_first(s.name)
                           or (o.id < s.id and capitalize_first(o.name) = capitalize_first(s.name))));

update varieties v
   set name = capitalize_first(v.name)
 where v.name <> capitalize_first(v.name)
   and not exists (select 1 from varieties o
                    where o.species_id = v.species_id and o.id <> v.id
                      and (o.name = capitalize_first(v.name)
                           or (o.id < v.id and capitalize_first(o.name) = capitalize_first(v.name))));
