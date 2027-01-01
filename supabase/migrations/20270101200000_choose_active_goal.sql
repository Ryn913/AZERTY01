-- Sans Premium, un seul objectif commun est modifiable. Le propriétaire choisit lequel, et peut changer d'avis.
-- Les autres restent visibles : rien n'est effacé.
create function public.set_active_goal(goal_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  target_family uuid;
begin
  -- Le groupe est bloqué un instant : deux choix en même temps passent l'un après l'autre.
  select f.id into target_family
    from public.goals as g join public.families as f on f.id = g.family_id
    where g.id = set_active_goal.goal_id and f.owner_id = auth.uid()
    for no key update of f;
  if not found then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire du groupe peut choisir l''objectif.');
  end if;
  perform private.require_consent();
  -- En deux fois : one_active_goal refuse deux objectifs actifs, même un instant.
  update public.goals as g set is_active = false
    where g.family_id = target_family and g.is_active and g.id <> set_active_goal.goal_id;
  update public.goals as g set is_active = true
    where g.id = set_active_goal.goal_id and not g.is_active;
end;
$$;
grant execute on function public.set_active_goal(uuid) to authenticated;
