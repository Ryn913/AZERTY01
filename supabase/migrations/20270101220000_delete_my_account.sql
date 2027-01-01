-- Supprimer son compte, sans laisser de trace.

-- Ce qui est lié au compte part avec lui. Le reste n'a pas de lien en base : il faut l'effacer à part.
-- « delete_my_account.test.sql » cherche la personne dans chaque table.
create function private.erase_account(user_id uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from auth.users as u where u.id = erase_account.user_id;
  -- Journal des connexions, avec l'e-mail, et connexions commencées chez Google.
  delete from auth.audit_log_entries as l where l.payload ->> 'actor_id' = erase_account.user_id::text;
  delete from auth.flow_state as f where f.user_id = erase_account.user_id;
  delete from private.failed_attempts as a where a.who = private.hash(erase_account.user_id::text);
  delete from private.recent_reports as r where r.who = private.hash(erase_account.user_id::text);
end;
$$;

-- Possible aussi sans accord actif. Réessayer ne fait pas d'erreur : la première réponse a pu se perdre.
create function public.delete_my_account() returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.erase_account(auth.uid());
-- La règle « owner_is_member » : un groupe garde toujours son propriétaire.
exception when foreign_key_violation then
  perform private.fail('OWNER_CANNOT_LEAVE', 'Il faut d''abord donner le groupe à un autre membre, ou le supprimer.');
end;
$$;
grant execute on function public.delete_my_account() to authenticated;

-- Refuser l'accord efface maintenant aussi ces traces.
create or replace function public.cancel_sign_up() returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select from public.profiles where id = auth.uid()) then
    perform private.fail('PROFILE_EXISTS', 'Ce compte est déjà utilisé.');
  end if;
  perform private.erase_account(auth.uid());
end;
$$;
