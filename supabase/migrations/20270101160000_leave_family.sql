-- Partir, retirer un membre, donner le groupe ou le supprimer.
-- La règle « owner_is_member » garantit qu'un groupe garde son propriétaire, même si deux demandes se croisent.

-- Comme pour un compte supprimé : les parts terminées restent, sans nom, et les autres redeviennent libres.
create function private.end_membership(family_id uuid, user_id uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.family_members as m
    where m.family_id = end_membership.family_id and m.user_id = end_membership.user_id;
  if not found then
    return; -- Déjà fait : la réponse d'un essai précédent a pu se perdre.
  end if;
  update public.goal_parts as p set assigned_to = null
    from public.goals as g
    where g.id = p.goal_id and g.family_id = end_membership.family_id and p.assigned_to = end_membership.user_id;
  delete from public.goal_progress as p
    using public.goals as g
    where g.id = p.goal_id and g.family_id = end_membership.family_id and p.user_id = end_membership.user_id;
exception when foreign_key_violation then
  perform private.fail('OWNER_CANNOT_LEAVE', 'Il faut d''abord donner le groupe à un autre membre, ou le supprimer.');
end;
$$;

-- Partir reste possible sans accord actif.
create function public.leave_family(family_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.end_membership(family_id, auth.uid());
end;
$$;

create function public.remove_member(family_id uuid, user_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform 1 from public.families as f
    where f.id = remove_member.family_id and f.owner_id = auth.uid() for no key update;
  if not found then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire du groupe peut retirer un membre.');
  end if;
  perform private.end_membership(family_id, user_id);
  -- Sinon, la personne retirée pourrait revenir avec un lien déjà reçu.
  update public.invitations as i set revoked_at = now()
    where i.family_id = remove_member.family_id and i.revoked_at is null;
end;
$$;

create function public.transfer_family(family_id uuid, new_owner_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.families as f set owner_id = transfer_family.new_owner_id
    where f.id = transfer_family.family_id and f.owner_id = auth.uid();
  if not found then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire peut donner le groupe.');
  end if;
exception when foreign_key_violation then
  perform private.fail('NOT_MEMBER', 'Cette personne ne fait pas partie du groupe.');
end;
$$;

create function public.delete_family(family_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.families as f where f.id = delete_family.family_id and f.owner_id = auth.uid();
  if not found then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire peut supprimer le groupe.');
  end if;
end;
$$;

grant execute on function
  public.leave_family(uuid), public.remove_member(uuid, uuid),
  public.transfer_family(uuid, uuid), public.delete_family(uuid)
  to authenticated;
