-- Sans accord actif, personne ne crée ni ne rejoint un groupe.
-- Les deux fonctions gardent leurs droits. Seule la ligne « require_consent » est nouvelle.
create function private.require_consent() returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select from public.consents where user_id = auth.uid() and type = 'account' and withdrawn_at is null
  ) then
    perform private.fail('CONSENT_REQUIRED', 'Il faut d''abord donner son accord.');
  end if;
end;
$$;

create or replace function public.create_family(name text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_id constant uuid := gen_random_uuid();
begin
  perform private.require_consent();
  -- Une seule requête : le groupe et son propriétaire dépendent l'un de l'autre.
  with family as (
    insert into public.families (id, name, owner_id) values (new_id, create_family.name, auth.uid())
  )
  insert into public.family_members (family_id, user_id) values (new_id, auth.uid());
  return new_id;
exception when unique_violation then
  perform private.fail('ALREADY_IN_FAMILY', 'Vous avez déjà un groupe.');
end;
$$;

create or replace function public.accept_invitation(token text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  invitation constant record := private.check_invitation(token);
begin
  if invitation.error is not null then
    return invitation.error;
  end if;
  perform private.require_consent();
  insert into public.family_members (family_id, user_id) values (invitation.family_id, auth.uid());
  return jsonb_build_object('family_id', invitation.family_id);
exception when unique_violation then
  perform private.fail('ALREADY_IN_FAMILY', 'Vous avez déjà un groupe.');
end;
$$;
