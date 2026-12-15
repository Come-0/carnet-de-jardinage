-- =============================================================
-- Carnet de Jardinage : 02, les règles d'accès
--
-- À exécuter après 01_tables.sql, de la même façon.
--
-- Principe : chacun ne voit et ne modifie que les jardins dont il
-- est membre. Supabase applique ces règles à chaque requête, quelle
-- que soit l'appli qui la fait : même quelqu'un qui récupère la clé
-- publique de l'appli ne verra rien qui ne le concerne pas.
--
-- Deux « rôles » existent côté Supabase :
--   authenticated : un utilisateur connecté
--   anon          : un visiteur non connecté (aucune règle ne le
--                   vise ici, il ne voit donc rien)
-- =============================================================


-- -------------------------------------------------------------
-- 1. Les utilisateurs connectés ont le droit d'utiliser les tables…
--    …dans la limite des règles de la partie 5.
-- -------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to authenticated;


-- -------------------------------------------------------------
-- 2. Fonctions d'aide, réutilisées par les règles
--
-- « security definer » : la fonction lit garden_members avec les
-- droits de son créateur. Sans cela, la règle de garden_members
-- ferait appel à elle-même, en boucle.
-- « set search_path = '' » : on écrit public.xxx en entier, pour
-- qu'on ne puisse pas glisser une fausse table à la place.
-- -------------------------------------------------------------

-- L'utilisateur connecté est-il membre de ce jardin ?
create function is_garden_member(target_garden uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.garden_members
    where garden_id = target_garden
      and user_id = auth.uid()
  );
$$;

-- L'utilisateur connecté est-il propriétaire de ce jardin ?
create function is_garden_owner(target_garden uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.garden_members
    where garden_id = target_garden
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

-- L'utilisateur connecté partage-t-il au moins un jardin avec cette personne ?
-- (sert à lire le catalogue des autres membres d'un jardin commun)
create function shares_a_garden_with(other_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.garden_members mine
    join public.garden_members theirs on theirs.garden_id = mine.garden_id
    where mine.user_id = auth.uid()
      and theirs.user_id = other_user
  );
$$;


-- -------------------------------------------------------------
-- 3. Le créateur d'un jardin en devient automatiquement propriétaire
--
-- Un « déclencheur » (trigger) lance une fonction à chaque insertion
-- dans gardens.
-- -------------------------------------------------------------
create function add_garden_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.garden_members (garden_id, user_id, role)
  values (new.id, new.created_by, 'owner');   -- new = la ligne qui vient d'être insérée
  return new;
end;
$$;

create trigger on_garden_created
  after insert on gardens
  for each row execute function add_garden_owner();


-- -------------------------------------------------------------
-- 4. Activer le filtrage ligne par ligne (Row Level Security)
--    Une fois activé, tout est interdit sauf ce qu'une règle autorise.
-- -------------------------------------------------------------
alter table gardens         enable row level security;
alter table garden_members  enable row level security;
alter table zones           enable row level security;
alter table locations       enable row level security;
alter table moves           enable row level security;
alter table species         enable row level security;
alter table varieties       enable row level security;
alter table plantings       enable row level security;
alter table journal_entries enable row level security;
alter table harvests        enable row level security;


-- -------------------------------------------------------------
-- 5. Les règles, table par table
--
--   using      : quelles lignes existantes on peut voir ou toucher
--   with check : à quoi doit ressembler une ligne qu'on écrit
--   for all    : la même règle pour lire, ajouter, modifier, supprimer
-- -------------------------------------------------------------

-- Jardins
-- Le créateur voit son jardin même avant d'être inscrit comme membre
-- (le déclencheur l'inscrit juste après l'insertion).
create policy gardens_read on gardens
  for select to authenticated
  using (created_by = auth.uid() or is_garden_member(id));

create policy gardens_create on gardens
  for insert to authenticated
  with check (created_by = auth.uid());

create policy gardens_edit on gardens
  for update to authenticated
  using (is_garden_member(id))
  with check (is_garden_member(id));

create policy gardens_delete on gardens                   -- seul le propriétaire supprime
  for delete to authenticated
  using (is_garden_owner(id));

-- Membres : visibles par les membres, gérés par le propriétaire.
-- Chacun peut aussi se retirer lui-même d'un jardin.
create policy members_read on garden_members
  for select to authenticated
  using (is_garden_member(garden_id));

create policy members_add on garden_members
  for insert to authenticated
  with check (is_garden_owner(garden_id));

create policy members_edit on garden_members
  for update to authenticated
  using (is_garden_owner(garden_id))
  with check (is_garden_owner(garden_id));

create policy members_remove on garden_members
  for delete to authenticated
  using (is_garden_owner(garden_id) or user_id = auth.uid());

-- Zones, emplacements, plantations : réservés aux membres du jardin
create policy zones_members on zones
  for all to authenticated
  using (is_garden_member(garden_id))
  with check (is_garden_member(garden_id));

create policy locations_members on locations
  for all to authenticated
  using (is_garden_member(garden_id))
  with check (is_garden_member(garden_id));

create policy plantings_members on plantings
  for all to authenticated
  using (is_garden_member(garden_id))
  with check (is_garden_member(garden_id));

-- Déplacements : accessibles si l'emplacement l'est.
-- La sous-requête ne « voit » que les emplacements autorisés ci-dessus.
create policy moves_members on moves
  for all to authenticated
  using (exists (select 1 from locations l where l.id = location_id))
  with check (exists (select 1 from locations l where l.id = location_id));

-- Journal et récoltes : accessibles si la plantation l'est
create policy journal_members on journal_entries
  for all to authenticated
  using (exists (select 1 from plantings p where p.id = planting_id))
  with check (exists (select 1 from plantings p where p.id = planting_id));

create policy harvests_members on harvests
  for all to authenticated
  using (exists (select 1 from plantings p where p.id = planting_id))
  with check (exists (select 1 from plantings p where p.id = planting_id));

-- Espèces : le propriétaire fait tout ; les personnes qui partagent
-- un jardin avec lui peuvent les lire (pour planter ses variétés).
create policy species_owner on species
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy species_shared_read on species
  for select to authenticated
  using (shares_a_garden_with(owner_id));

-- Variétés : lisibles si leur espèce l'est, modifiables par le
-- propriétaire de l'espèce.
create policy varieties_read on varieties
  for select to authenticated
  using (exists (select 1 from species s where s.id = species_id));

create policy varieties_owner on varieties
  for all to authenticated
  using (exists (select 1 from species s where s.id = species_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from species s where s.id = species_id and s.owner_id = auth.uid()));
