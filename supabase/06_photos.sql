-- =============================================================
-- Carnet de Jardinage : 06, les photos
--
-- À exécuter après 05_finitions.sql, de la même façon
-- (SQL Editor → New query → coller → Run).
--
-- Les photos ne vont pas dans les tables : Supabase les range dans
-- un espace de fichiers séparé, le « Storage », organisé en
-- « buckets » (des dossiers racine). La table journal_entries garde
-- seulement le chemin de la photo dans ce stockage.
-- =============================================================


-- -------------------------------------------------------------
-- 1. Une photo, facultative, par entrée de journal
-- -------------------------------------------------------------
alter table journal_entries add column photo_path text;


-- -------------------------------------------------------------
-- 2. Le bucket des photos
--    public = false : on ne peut pas voir une photo juste avec son
--    adresse ; il faut y avoir droit (règles ci-dessous).
--    5 Mo maximum par fichier, et seulement des JPEG : l'appli
--    compresse chaque photo avant de l'envoyer.
-- -------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg']);


-- -------------------------------------------------------------
-- 3. Les règles d'accès aux fichiers
--
-- L'appli range chaque photo à l'adresse :
--     <id du jardin>/<id de la plantation>/<nom unique>.jpg
-- storage.foldername(name) découpe ce chemin en dossiers ;
-- [1] est le premier, donc l'identifiant du jardin.
-- On compare avec les jardins dont la personne connectée est membre :
-- même règle que pour les tables, les photos d'un jardin sont
-- réservées à ses membres.
-- -------------------------------------------------------------
create policy photos_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] in (
      select garden_id::text from public.garden_members where user_id = auth.uid()
    )
  );

create policy photos_add on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] in (
      select garden_id::text from public.garden_members where user_id = auth.uid()
    )
  );

create policy photos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] in (
      select garden_id::text from public.garden_members where user_id = auth.uid()
    )
  );
