-- =============================================================
-- Carnet de Jardinage : 03, les membres d'un jardin
--
-- À exécuter après 02_access_rules.sql, de la même façon
-- (SQL Editor → New query → coller → Run).
--
-- Supabase range les comptes (e-mails, mots de passe) dans une zone
-- protégée, auth.users, que l'appli ne peut pas lire. C'est voulu :
-- personne ne doit pouvoir parcourir la liste des comptes.
-- Ces deux fonctions font donc le travail côté base, après avoir
-- vérifié que la personne qui les appelle en a le droit.
-- =============================================================


-- -------------------------------------------------------------
-- Ajoute un membre à un jardin à partir de son e-mail.
-- Réservé au propriétaire. La personne invitée doit déjà avoir
-- créé son compte dans l'appli.
-- -------------------------------------------------------------
create function add_garden_member(target_garden uuid, member_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  new_member uuid;   -- identifiant du compte trouvé
begin
  -- 1. Seul le propriétaire peut inviter
  if not public.is_garden_owner(target_garden) then
    raise exception 'Seul le propriétaire du jardin peut inviter quelqu''un.';
  end if;

  -- 2. Chercher le compte qui a cet e-mail, sans tenir compte des majuscules
  select id into new_member
  from auth.users
  where lower(email) = lower(trim(member_email));

  if new_member is null then
    raise exception 'Aucun compte avec cet e-mail : la personne doit d''abord créer son compte.';
  end if;

  -- 3. L'ajouter comme membre ; s'il l'est déjà, rien ne se passe
  insert into public.garden_members (garden_id, user_id, role)
  values (target_garden, new_member, 'member')
  on conflict (garden_id, user_id) do nothing;
end;
$$;


-- -------------------------------------------------------------
-- Liste les membres d'un jardin avec leur e-mail.
-- Ne renvoie rien si la personne qui appelle n'est pas membre.
-- -------------------------------------------------------------
create function list_garden_members(target_garden uuid)
returns table (user_id uuid, email text, role text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, u.email::text, m.role
  from public.garden_members m
  join auth.users u on u.id = m.user_id
  where m.garden_id = target_garden
    and public.is_garden_member(target_garden)
  order by m.role desc, u.email;   -- le propriétaire d'abord ('owner' vient après 'member')
$$;


-- -------------------------------------------------------------
-- Droits : seuls les utilisateurs connectés peuvent les appeler
-- -------------------------------------------------------------
revoke execute on function add_garden_member(uuid, text) from public, anon;
revoke execute on function list_garden_members(uuid) from public, anon;
grant execute on function add_garden_member(uuid, text) to authenticated;
grant execute on function list_garden_members(uuid) to authenticated;
