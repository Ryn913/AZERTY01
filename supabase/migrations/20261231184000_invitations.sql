-- Liens d'invitation : plusieurs personnes peuvent utiliser le même lien pendant 7 jours.
-- Seule l'empreinte du jeton est gardée : une fuite de la base ne donne aucun lien.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz
);
create index on public.invitations (family_id);

alter table public.invitations enable row level security;

create policy "Le propriétaire voit les invitations de son groupe"
  on public.invitations for select to authenticated
  using (family_id in (select id from public.families where owner_id = (select auth.uid())));

-- Toutes les colonnes sauf l'empreinte.
grant select (id, family_id, created_at, expires_at, revoked_at) on public.invitations to authenticated;

-- Essais ratés, pour bloquer une heure après 10 échecs. Effacés au bout d'une heure.
create table private.failed_attempts (
  who bytea not null, -- empreinte du compte, ou de l'adresse IP pour un visiteur
  attempted_at timestamptz not null default now()
);
create index on private.failed_attempts (who);
alter table private.failed_attempts enable row level security;

create function private.hash(value text) returns bytea
language sql immutable strict
set search_path = ''
as $$ select sha256(convert_to(value, 'UTF8')) $$;

-- Le groupe d'un lien valable, ou une erreur à renvoyer telle quelle.
-- L'erreur est renvoyée et non levée : lever une erreur effacerait l'essai raté qu'on vient de noter.
create function private.check_invitation(token text, out family_id uuid, out error jsonb)
language plpgsql security definer
set search_path = ''
as $$
declare
  headers constant jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  caller constant bytea := private.hash(coalesce(
    auth.uid()::text, headers ->> 'cf-connecting-ip', split_part(headers ->> 'x-forwarded-for', ',', 1), ''
  ));
begin
  delete from private.failed_attempts where attempted_at <= now() - interval '1 hour';

  if (select count(*) from private.failed_attempts where who = caller) >= 10 then
    error := '{"code": "TOO_MANY_ATTEMPTS", "message": "Trop d''essais. Réessayez dans une heure."}';
  else
    select i.family_id into family_id from public.invitations as i
      where i.token_hash = private.hash(token) and i.revoked_at is null and i.expires_at > now();
    if family_id is null then
      insert into private.failed_attempts (who) values (caller);
      error := '{"code": "INVITATION_INVALID", "message": "Ce lien n''est pas valable ou a expiré."}';
    end if;
  end if;

  if error is not null then
    perform set_config('response.status', '400', true);
  end if;
end;
$$;

-- Retourne le jeton. C'est la seule fois où il est visible.
create function public.create_invitation(family_id uuid) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  token constant text := encode(extensions.gen_random_bytes(16), 'hex'); -- 128 bits
begin
  if not exists (
    select from public.families as f where f.id = create_invitation.family_id and f.owner_id = auth.uid()
  ) then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire du groupe peut inviter.');
  end if;
  insert into public.invitations (family_id, token_hash) values (create_invitation.family_id, private.hash(token));
  return token;
end;
$$;

create function public.revoke_invitation(invitation_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.invitations as i set revoked_at = coalesce(i.revoked_at, now())
    from public.families as f
    where i.id = invitation_id and f.id = i.family_id and f.owner_id = auth.uid();
  if not found then
    perform private.fail('NOT_OWNER', 'Seul le propriétaire du groupe peut annuler une invitation.');
  end if;
end;
$$;

-- Visible sans compte : le nom du groupe et de la personne qui invite, rien d'autre.
create function public.preview_invitation(token text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  invitation constant record := private.check_invitation(token);
begin
  if invitation.error is not null then
    return invitation.error;
  end if;
  return (
    select jsonb_build_object('family_name', f.name, 'invited_by', p.display_name)
    from public.families as f join public.profiles as p on p.id = f.owner_id
    where f.id = invitation.family_id
  );
end;
$$;

create function public.accept_invitation(token text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  invitation constant record := private.check_invitation(token);
begin
  if invitation.error is not null then
    return invitation.error;
  end if;
  insert into public.family_members (family_id, user_id) values (invitation.family_id, auth.uid());
  return jsonb_build_object('family_id', invitation.family_id);
exception when unique_violation then
  perform private.fail('ALREADY_IN_FAMILY', 'Vous avez déjà un groupe.');
end;
$$;

grant execute on function
  public.create_invitation(uuid), public.revoke_invitation(uuid), public.accept_invitation(text)
  to authenticated;
grant execute on function public.preview_invitation(text) to anon, authenticated;
