-- Outils internes, invisibles depuis l'API.
create schema private;
grant usage on schema private to authenticated;

-- Une erreur prévue, renvoyée par l'API sous la forme { "code": "...", "message": "..." }.
create function private.fail(code text, message text) returns void
language plpgsql
set search_path = ''
as $$
begin
  raise sqlstate 'PGRST' using
    message = json_build_object('code', code, 'message', message),
    detail = '{"status": 400, "headers": {}}';
end;
$$;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '\S' and char_length(name) <= 50),
  owner_id uuid not null,
  created_at timestamptz not null default now()
);

create table public.family_members (
  user_id uuid primary key references public.profiles on delete cascade, -- un seul groupe par personne
  family_id uuid not null references public.families on delete cascade,
  joined_at timestamptz not null default now(),
  unique (family_id, user_id)
);

-- Le propriétaire est toujours un membre : il ne peut pas partir sans transférer ou supprimer le groupe.
alter table public.families
  add constraint owner_is_member foreign key (id, owner_id) references public.family_members (family_id, user_id);

-- 6 membres maximum. Le verrou fait passer les arrivées dans un même groupe une par une.
create function private.check_family_size() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform 1 from public.families where id = new.family_id for no key update;
  if (select count(*) from public.family_members where family_id = new.family_id) >= 6 then
    perform private.fail('FAMILY_FULL', 'Ce groupe a déjà 6 membres.');
  end if;
  return new;
end;
$$;

create trigger check_family_size
  before insert or update of family_id on public.family_members
  for each row execute function private.check_family_size();

-- Le groupe de la personne connectée. Passe outre RLS, sinon la règle de family_members s'appellerait elle-même.
create function private.my_family_id() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select family_id from public.family_members where user_id = auth.uid();
$$;
grant execute on function private.my_family_id() to authenticated;

alter table public.families enable row level security;
alter table public.family_members enable row level security;

create policy "Les membres voient leur groupe"
  on public.families for select to authenticated using (id = (select private.my_family_id()));
create policy "Les membres voient les membres de leur groupe"
  on public.family_members for select to authenticated using (family_id = (select private.my_family_id()));
create policy "Les membres voient les profils de leur groupe"
  on public.profiles for select to authenticated using (id in (select user_id from public.family_members));

-- Lecture seule : les changements passent par des fonctions.
grant select on public.families, public.family_members to authenticated;

create function public.create_family(name text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_id constant uuid := gen_random_uuid();
begin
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
grant execute on function public.create_family(text) to authenticated;
