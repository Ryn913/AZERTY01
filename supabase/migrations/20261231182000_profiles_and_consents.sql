-- Le minimum sur chaque personne. Tout s'efface avec le compte (on delete cascade).
create table public.profiles (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  display_name text not null check (display_name ~ '\S' and char_length(display_name) <= 50),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Chacun lit son profil"
  on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Chacun crée son profil"
  on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "Chacun modifie son profil"
  on public.profiles for update to authenticated using (id = (select auth.uid()));

-- L'identifiant et la date viennent toujours de la base.
grant select, insert (display_name), update (display_name) on public.profiles to authenticated;

-- Preuve de chaque accord. Un accord retiré reste écrit ; le redonner ajoute une ligne.
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type ~ '\S' and char_length(type) <= 50),
  version text not null check (version ~ '\S' and char_length(version) <= 50),
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create index on public.consents (user_id);
create unique index one_active_consent on public.consents (user_id, type, version)
  where withdrawn_at is null;

-- La date du retrait est celle du serveur, quelle que soit la valeur envoyée.
create function public.set_withdrawal_date() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.withdrawn_at := now();
  return new;
end;
$$;

create trigger set_withdrawal_date
  before update on public.consents
  for each row execute function public.set_withdrawal_date();

alter table public.consents enable row level security;

create policy "Chacun lit ses accords"
  on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy "Chacun donne son accord"
  on public.consents for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Chacun retire son accord, une seule fois"
  on public.consents for update to authenticated
  using (user_id = (select auth.uid()) and withdrawn_at is null)
  with check (user_id = (select auth.uid()));

grant select, insert (type, version), update (withdrawn_at) on public.consents to authenticated;
