-- Sans accord actif, rien ne s'enregistre dans les objectifs. Lire et effacer restent possibles.
create function private.has_consent() returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.consents where user_id = auth.uid() and type = 'account' and withdrawn_at is null
  );
$$;
grant execute on function private.has_consent() to authenticated;

-- « restrictive » : s'ajoute aux règles existantes. « with check » : pour créer et modifier seulement.
create policy "Rien ne s'enregistre sans accord" on public.goals
  as restrictive to authenticated with check ((select private.has_consent()));
create policy "Rien ne s'enregistre sans accord" on public.goal_parts
  as restrictive to authenticated with check ((select private.has_consent()));
create policy "Rien ne s'enregistre sans accord" on public.goal_progress
  as restrictive to authenticated with check ((select private.has_consent()));

-- L'application choisit l'identifiant : si la réponse se perd, réessayer ne crée pas un deuxième objectif.
grant insert (id) on public.goals to authenticated;
