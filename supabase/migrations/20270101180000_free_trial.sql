-- Essai gratuit de 7 jours, sans carte bancaire. À la fin, le groupe redevient gratuit : rien n'est effacé.

-- Qui a déjà commencé un essai. Reste même si la personne supprime son groupe, et part avec son compte.
create table private.trials (
  user_id uuid primary key references public.profiles on delete cascade,
  started_at timestamptz not null default now()
);
alter table private.trials enable row level security;

-- Une seule fois par propriétaire, et une seule fois par groupe : sinon, donner le groupe relancerait l'essai.
create function public.start_trial(family_id uuid) returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  ends_at timestamptz;
begin
  select f.trial_ends_at into ends_at from public.families as f
    where f.id = start_trial.family_id and f.owner_id = auth.uid() for no key update;
  if not found then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire peut commencer l''essai.');
  end if;
  perform private.require_consent();
  if ends_at is not null then
    raise unique_violation;
  end if;
  insert into private.trials (user_id) values (auth.uid());
  update public.families as f set trial_ends_at = now() + interval '7 days'
    where f.id = start_trial.family_id returning f.trial_ends_at into ends_at;
  return ends_at;
exception when unique_violation then
  perform private.fail('TRIAL_USED', 'L''essai gratuit a déjà été utilisé.');
end;
$$;
grant execute on function public.start_trial(uuid) to authenticated;
