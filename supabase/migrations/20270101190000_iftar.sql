-- Planning de l'iftar et liste de courses, pour un groupe Premium ou pendant l'essai.
-- Ensuite, tout reste visible, mais plus rien ne se modifie.

create function private.can_edit_iftar(family_id uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select family_id = private.my_family_id() and private.is_premium(family_id);
$$;
grant execute on function private.can_edit_iftar(uuid) to authenticated;

create table public.iftar_meals (
  family_id uuid not null references public.families on delete cascade,
  date date not null,
  cook_id uuid,
  menu text check (menu ~ '\S' and char_length(menu) <= 200),
  notes text check (notes ~ '\S' and char_length(notes) <= 500),
  primary key (family_id, date), -- un seul repas par jour et par groupe

  -- Seul un membre cuisine. S'il part, le repas reste, sans cuisinier.
  constraint cook_is_member foreign key (family_id, cook_id)
    references public.family_members (family_id, user_id) on delete set null (cook_id)
);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  label text not null check (label ~ '\S' and char_length(label) <= 100),
  quantity text check (quantity ~ '\S' and char_length(quantity) <= 50),
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.shopping_items (family_id);

-- La date est celle du serveur. Si deux personnes cochent en même temps, la première compte.
create function private.set_checked_date() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.checked_at is not null then
    new.checked_at := coalesce(old.checked_at, now());
  end if;
  return new;
end;
$$;

create trigger set_checked_date
  before update on public.shopping_items
  for each row execute function private.set_checked_date();

alter table public.iftar_meals enable row level security;
alter table public.shopping_items enable row level security;

create policy "Les membres voient leur planning"
  on public.iftar_meals for select to authenticated using (family_id = (select private.my_family_id()));
create policy "Les membres ajoutent un repas"
  on public.iftar_meals for insert to authenticated with check (private.can_edit_iftar(family_id));
create policy "Les membres modifient un repas"
  on public.iftar_meals for update to authenticated using (private.can_edit_iftar(family_id));
create policy "Les membres effacent un repas"
  on public.iftar_meals for delete to authenticated using (private.can_edit_iftar(family_id));

create policy "Les membres voient leurs courses"
  on public.shopping_items for select to authenticated using (family_id = (select private.my_family_id()));
create policy "Les membres ajoutent un article"
  on public.shopping_items for insert to authenticated with check (private.can_edit_iftar(family_id));
create policy "Les membres modifient un article"
  on public.shopping_items for update to authenticated using (private.can_edit_iftar(family_id));
create policy "Les membres retirent un article"
  on public.shopping_items for delete to authenticated using (private.can_edit_iftar(family_id));

-- Comme pour les objectifs : sans accord, lire et effacer restent possibles.
create policy "Rien ne s'enregistre sans accord" on public.iftar_meals
  as restrictive to authenticated with check ((select private.has_consent()));
create policy "Rien ne s'enregistre sans accord" on public.shopping_items
  as restrictive to authenticated with check ((select private.has_consent()));

-- L'API réécrit aussi family_id et date quand elle remplace le repas d'un jour.
grant select, delete, insert (family_id, date, cook_id, menu, notes), update (family_id, date, cook_id, menu, notes)
  on public.iftar_meals to authenticated;
grant select, delete, insert (id, family_id, label, quantity), update (label, quantity, checked_at)
  on public.shopping_items to authenticated;
