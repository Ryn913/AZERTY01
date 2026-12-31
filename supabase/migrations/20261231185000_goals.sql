-- Fin de l'essai gratuit. Seul le serveur l'écrit.
alter table public.families add column trial_ends_at timestamptz;

-- Le groupe de la personne connectée est-il Premium ? Sans groupe : non.
create function private.is_premium() returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select from public.families where id = private.my_family_id() and trial_ends_at > now());
$$;
grant execute on function private.is_premium() to authenticated;

-- Objectifs personnels (user_id) ou communs (family_id).
-- Sans Premium, on les voit et on peut les effacer, mais plus les créer ni les modifier.
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete cascade,
  family_id uuid references public.families on delete cascade,
  type text not null check (type ~ '\S' and char_length(type) <= 50),
  title text not null check (title ~ '\S' and char_length(title) <= 100),
  target int not null check (target between 1 and 100000),
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),

  constraint personal_or_shared check (num_nonnulls(user_id, family_id) = 1),
  constraint ends_after_start check (end_date >= start_date)
);
create index on public.goals (user_id);
create index on public.goals (family_id);

alter table public.goals enable row level security;

create policy "Chacun voit ses objectifs et ceux de son groupe"
  on public.goals for select to authenticated
  using (user_id = (select auth.uid()) or family_id = (select private.my_family_id()));
create policy "Chacun crée pour soi, le propriétaire pour son groupe"
  on public.goals for insert to authenticated
  with check (
    (select private.is_premium())
    and (user_id = (select auth.uid()) or family_id in (select id from public.families where owner_id = (select auth.uid())))
  );
create policy "Chacun modifie ses objectifs, le propriétaire ceux du groupe"
  on public.goals for update to authenticated
  using (
    (select private.is_premium())
    and (user_id = (select auth.uid()) or family_id in (select id from public.families where owner_id = (select auth.uid())))
  );
create policy "Chacun supprime ses objectifs, le propriétaire ceux du groupe"
  on public.goals for delete to authenticated
  using (user_id = (select auth.uid()) or family_id in (select id from public.families where owner_id = (select auth.uid())));

-- Un objectif personnel ne peut pas devenir commun, ni l'inverse.
grant select, delete,
  insert (user_id, family_id, type, title, target, start_date, end_date),
  update (type, title, target, start_date, end_date)
  on public.goals to authenticated;

-- Une ligne par part prise, par exemple un juz sur 30. Une part sans ligne est libre.
create table public.goal_parts (
  goal_id uuid not null references public.goals on delete cascade,
  part_number int not null check (part_number > 0),
  assigned_to uuid default auth.uid() references public.profiles on delete set null,
  completed_at timestamptz,
  primary key (goal_id, part_number) -- une part n'est jamais prise deux fois
);
create index on public.goal_parts (assigned_to);

-- La date est celle du serveur, quelle que soit la valeur envoyée.
create function private.set_completion_date() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.completed_at is not null then
    new.completed_at := coalesce(old.completed_at, now());
  end if;
  return new;
end;
$$;

create trigger set_completion_date
  before update on public.goal_parts
  for each row execute function private.set_completion_date();

-- Quand un compte est supprimé, ses parts terminées restent, sans nom. Les autres redeviennent libres.
create function private.free_part() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.goal_parts where goal_id = new.goal_id and part_number = new.part_number;
  return null;
end;
$$;

create trigger free_part
  after update on public.goal_parts
  for each row when (new.assigned_to is null and new.completed_at is null)
  execute function private.free_part();

-- Réduire un objectif ne fait pas disparaître une part déjà prise.
create function private.check_target() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select from public.goal_parts where goal_id = new.id and part_number > new.target) then
    perform private.fail('PART_TAKEN', 'Une part au-delà de ce nombre est déjà prise.');
  end if;
  return new;
end;
$$;

create trigger check_target
  before update of target on public.goals
  for each row execute function private.check_target();

alter table public.goal_parts enable row level security;

create policy "Les parts se voient comme leur objectif"
  on public.goal_parts for select to authenticated using (goal_id in (select id from public.goals));
create policy "Chacun prend une part libre"
  on public.goal_parts for insert to authenticated
  with check (
    (select private.is_premium())
    and assigned_to = (select auth.uid())
    and part_number <= (select target from public.goals where id = goal_id)
  );
create policy "Chacun coche ses parts"
  on public.goal_parts for update to authenticated
  using (
    (select private.is_premium())
    and assigned_to = (select auth.uid())
    and goal_id in (select id from public.goals)
  );
create policy "Chacun rend ses parts"
  on public.goal_parts for delete to authenticated using (assigned_to = (select auth.uid()));

grant select, delete, insert (goal_id, part_number), update (completed_at) on public.goal_parts to authenticated;

-- Avancée notée par une personne pour un jour, dans l'unité de l'objectif.
create table public.goal_progress (
  goal_id uuid not null references public.goals on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  date date not null,
  amount int not null check (amount between 1 and 100000),
  primary key (goal_id, user_id, date)
);
create index on public.goal_progress (user_id);

alter table public.goal_progress enable row level security;

create policy "L'avancée se voit comme son objectif"
  on public.goal_progress for select to authenticated using (goal_id in (select id from public.goals));
create policy "Chacun note son avancée"
  on public.goal_progress for insert to authenticated
  with check (
    (select private.is_premium())
    and user_id = (select auth.uid())
    and goal_id in (select id from public.goals)
  );
create policy "Chacun corrige son avancée"
  on public.goal_progress for update to authenticated
  using (
    (select private.is_premium())
    and user_id = (select auth.uid())
    and goal_id in (select id from public.goals)
  );
create policy "Chacun efface son avancée"
  on public.goal_progress for delete to authenticated using (user_id = (select auth.uid()));

-- L'API réécrit aussi goal_id et date quand elle remplace l'avancée d'un jour.
grant select, delete, insert (goal_id, date, amount), update (goal_id, date, amount)
  on public.goal_progress to authenticated;
