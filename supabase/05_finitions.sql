-- =============================================================
-- Carnet de Jardinage : 05, les finitions
--
-- À exécuter après 04_moves.sql, de la même façon
-- (SQL Editor → New query → coller → Run).
-- =============================================================


-- -------------------------------------------------------------
-- 1. Chaque nouvelle espèce reçoit automatiquement une variété
--    « Commune », à choisir quand on ne connaît pas la variété.
--    Sans variété, une espèce ne pourrait pas être plantée.
--
-- Le déclencheur s'exécute avec les droits de la personne qui crée
-- l'espèce : les règles d'accès s'appliquent normalement.
-- -------------------------------------------------------------
create function add_default_variety()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  insert into public.varieties (species_id, name)
  values (new.id, 'Commune');   -- new = l'espèce qui vient d'être créée
  return new;
end;
$$;

create trigger on_species_created
  after insert on species
  for each row execute function add_default_variety();


-- -------------------------------------------------------------
-- 2. Rattrapage : les espèces déjà créées qui n'ont aucune variété
--    en reçoivent une « Commune » elles aussi.
-- -------------------------------------------------------------
insert into varieties (species_id, name)
select s.id, 'Commune'
from species s
where not exists (select 1 from varieties v where v.species_id = s.id);


-- -------------------------------------------------------------
-- 3. Une fonction minuscule, appelée chaque jour par la tâche
--    anti-pause de GitHub (.github/workflows/keep-alive.yml).
--    Elle ne lit aucune donnée : elle renvoie juste l'heure de la
--    base. L'appeler suffit à montrer à Supabase que le projet vit.
--    Elle est ouverte aux visiteurs non connectés (anon), puisque
--    la tâche GitHub n'a que la clé publique.
-- -------------------------------------------------------------
create function keep_alive()
returns timestamptz
language sql stable set search_path = ''
as $$
  select now();
$$;

grant execute on function keep_alive() to anon;
