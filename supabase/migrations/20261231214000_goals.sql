-- Fin de l'essai gratuit. Seul le serveur l'écrit.
alter table public.families add column trial_ends_at timestamptz;

create function private.is_premium(family_id uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select from public.families as f where f.id = is_premium.family_id and f.trial_ends_at > now());
$$;
grant execute on function private.is_premium(uuid) to authenticated;

-- Objectifs personnels (user_id) ou communs (family_id).
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete cascade,
  family_id uuid references public.families on delete cascade,
  type text not null check (type ~ '\S' and char_length(type) <= 50),
  title text not null check (title ~ '\S' and char_length(title) <= 100),
  target int not null check (target between 1 and 100000),
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false, -- l'objectif commun qui reste modifiable sans Premium
  created_at timestamptz not null default now(),

  constraint personal_or_shared check (num_nonnulls(user_id, family_id) = 1),
  constraint ends_after_start check (end_date >= start_date)
);
create index on public.goals (user_id);
create index on public.goals (family_id);
create unique index one_active_goal on public.goals (family_id) where is_active;

-- Le premier objectif commun est l'actif. Si deux arrivent en même temps, one_active_goal en refuse un.
create function private.set_active_goal() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_active := new.family_id is not null and not exists (
    select from public.goals where family_id = new.family_id and is_active
  );
  return new;
end;
$$;

create trigger set_active_goal
  before insert on public.goals
  for each row execute function private.set_active_goal();

-- Prendre des parts et noter son avancée : dans mon objectif, ou dans celui de mon groupe
-- s'il est actif ou si le groupe est Premium.
create function private.can_contribute(goal public.goals) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(
    goal.user_id = auth.uid(),
    goal.family_id = private.my_family_id() and (goal.is_active or private.is_premium(goal.family_id))
  );
$$;

-- Créer, modifier et supprimer : mon objectif, ou celui du groupe dont je suis propriétaire.
create function private.can_manage(goal public.goals) returns boolean
language sql stable
set search_path = ''
as $$
  select private.can_contribute(goal) and (
    goal.user_id is not null
    or exists (select from public.families as f where f.id = goal.family_id and f.owner_id = auth.uid())
  );
$$;
grant execute on function private.can_contribute(public.goals), private.can_manage(public.goals) to authenticated;

alter table public.goals enable row level security;

create policy "Chacun voit ses objectifs et ceux de son groupe"
  on public.goals for select to authenticated
  using (user_id = (select auth.uid()) or family_id = (select private.my_family_id()));
create policy "Chacun crée pour soi, le propriétaire pour son groupe"
  on public.goals for insert to authenticated with check (private.can_manage(goals));
create policy "Chacun modifie ses objectifs, le propriétaire ceux du groupe"
  on public.goals for update to authenticated using (private.can_manage(goals));
create policy "Chacun supprime ses objectifs, le propriétaire ceux du groupe"
  on public.goals for delete to authenticated using (private.can_manage(goals));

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
    assigned_to = (select auth.uid())
    and (select private.can_contribute(g) and part_number <= g.target from public.goals as g where g.id = goal_id)
  );
create policy "Chacun coche ses parts"
  on public.goal_parts for update to authenticated
  using (
    assigned_to = (select auth.uid())
    and (select private.can_contribute(g) from public.goals as g where g.id = goal_id)
  );
create policy "Chacun rend ses parts"
  on public.goal_parts for delete to authenticated
  using (
    assigned_to = (select auth.uid())
    and (select private.can_contribute(g) from public.goals as g where g.id = goal_id)
  );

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
    user_id = (select auth.uid())
    and (select private.can_contribute(g) from public.goals as g where g.id = goal_id)
  );
create policy "Chacun corrige son avancée"
  on public.goal_progress for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.can_contribute(g) from public.goals as g where g.id = goal_id)
  );
create policy "Chacun efface son avancée"
  on public.goal_progress for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.can_contribute(g) from public.goals as g where g.id = goal_id)
  );

-- L'API réécrit aussi goal_id et date quand elle remplace l'avancée d'un jour.
grant select, delete, insert (goal_id, date, amount), update (goal_id, date, amount)
  on public.goal_progress to authenticated;
