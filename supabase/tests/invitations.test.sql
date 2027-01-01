-- Personnes fictives : 1 propriétaire et 3 membre de la famille A, 2 propriétaire de B, les autres sans groupe.
begin;
select plan(36);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;
create function pg_temp.visit(ip text) returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true),
    set_config('request.headers', json_build_object('x-forwarded-for', ip)::text, true);
$$;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 9) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Exemple ' || n from generate_series(1, 9) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', 'exemple' from generate_series(1, 9) as n;

create temp table data (name text primary key, value text);
grant all on data to anon, authenticated;

select pg_temp.log_in(2);
insert into data select 'family B', public.create_family('Famille B');
reset role;
select pg_temp.log_in(1);
insert into data select 'family A', public.create_family('Famille A');
reset role;
insert into public.family_members (user_id, family_id) select pg_temp.person(3), value::uuid from data where name = 'family A';

-- Créer un lien
select pg_temp.log_in(1);
select lives_ok(
  $$ insert into data select 'token', public.create_invitation(value::uuid) from data where name = 'family A' $$,
  'Le propriétaire crée un lien'
);
select matches((select value from data where name = 'token'), '^[0-9a-f]{32}$', 'Le jeton fait 128 bits');
select results_eq(
  'select expires_at, revoked_at from public.invitations',
  $$ values (now() + interval '7 days', null::timestamptz) $$, 'Le lien dure 7 jours'
);
select throws_ok('select token_hash from public.invitations', '42501', null, 'L''empreinte ne sort pas de la base');
select throws_ok(
  $$ select public.create_invitation(value::uuid) from data where name = 'family B' $$,
  'PGRST', null, 'Pas de lien vers le groupe d''une autre personne'
);
reset role;
select is_empty(
  $$ select 1 from public.invitations, data where data.name = 'token' and invitations::text like '%' || value || '%' $$,
  'La base ne contient pas le lien'
);

select pg_temp.log_in(3);
select throws_ok(
  $$ select public.create_invitation(value::uuid) from data where name = 'family A' $$,
  'PGRST', '{"code" : "NOT_OWNER", "message" : "Seul le propriétaire du groupe peut inviter."}',
  'Un simple membre ne crée pas de lien'
);
select is_empty('select id from public.invitations', 'Il ne voit pas les invitations');
reset role;
select pg_temp.log_in(2);
select is_empty('select id from public.invitations', 'Une autre famille non plus');
reset role;
insert into data select 'invitation', id from public.invitations;
select pg_temp.log_in(2);
select throws_ok(
  $$ select public.revoke_invitation(value::uuid) from data where name = 'invitation' $$,
  'PGRST', null, 'Elle ne peut pas annuler le lien'
);
reset role;

-- Personne n'écrit directement, et un visiteur ne fait que regarder
select pg_temp.log_in(1);
select throws_ok(query, '42501', null, 'Refusé, même au propriétaire : ' || query)
from unnest(array[
  $$insert into public.invitations (family_id, token_hash) values (gen_random_uuid(), '')$$,
  'update public.invitations set expires_at = now()',
  'delete from public.invitations'
]) as query;
reset role;
select pg_temp.visit('192.0.2.1');
select throws_ok(query, '42501', null, 'Visiteur refusé : ' || query)
from unnest(array[
  'select id from public.invitations',
  $$insert into public.invitations (family_id, token_hash) values (gen_random_uuid(), '')$$,
  'update public.invitations set expires_at = now()',
  'delete from public.invitations',
  'select public.create_invitation(gen_random_uuid())',
  'select public.revoke_invitation(gen_random_uuid())',
  $$select public.accept_invitation('faux')$$
]) as query;

-- Voir l'invitation sans compte
select is(
  (select public.preview_invitation(value) from data where name = 'token'),
  '{"family_name": "Famille A", "invited_by": "Exemple 1"}', 'Un visiteur voit le groupe et qui invite, rien d''autre'
);
select is(public.preview_invitation('faux') ->> 'code', 'INVITATION_INVALID', 'Un lien faux est refusé');
select is(current_setting('response.status'), '400', 'L''API répond par une erreur');
select is(public.preview_invitation(null) ->> 'code', 'INVITATION_INVALID', 'Un lien vide aussi');

-- Accepter
reset role;
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(4);
select pg_temp.log_in(4);
select throws_ok(
  $$ select public.accept_invitation(value) from data where name = 'token' $$,
  'PGRST', '{"code" : "CONSENT_REQUIRED", "message" : "Il faut d''abord donner son accord."}',
  'Sans accord actif, on ne rejoint pas le groupe'
);
select is_empty('select * from public.families', 'Rien n''est enregistré');
insert into public.consents (type, version) values ('account', 'exemple');
select is(
  (select public.accept_invitation(value) from data where name = 'token') ->> 'family_id',
  (select value from data where name = 'family A'), 'Une personne rejoint le groupe'
);
select results_eq('select name from public.families', array['Famille A'], 'Elle voit le groupe tout de suite');
reset role;
select pg_temp.log_in(2);
select throws_ok(
  $$ select public.accept_invitation(value) from data where name = 'token' $$,
  'PGRST', '{"code" : "ALREADY_IN_FAMILY", "message" : "Vous avez déjà un groupe."}',
  'Une personne qui a déjà un groupe est refusée'
);
reset role;
insert into public.family_members (user_id, family_id)
  select pg_temp.person(n), value::uuid from generate_series(5, 7) as n, data where name = 'family A';
select pg_temp.log_in(8);
select throws_ok(
  $$ select public.accept_invitation(value) from data where name = 'token' $$,
  'PGRST', '{"code" : "FAMILY_FULL", "message" : "Ce groupe a déjà 6 membres."}', 'Un groupe complet est refusé'
);

-- Lien annulé, puis lien expiré
reset role;
select pg_temp.log_in(1);
select public.revoke_invitation(value::uuid) from data where name = 'invitation';
reset role;
select pg_temp.log_in(8);
select is(
  (select public.accept_invitation(value) from data where name = 'token') ->> 'code',
  'INVITATION_INVALID', 'Un lien annulé est refusé'
);
reset role;
update public.invitations set revoked_at = null, expires_at = now();
select pg_temp.log_in(8);
select is(
  (select public.accept_invitation(value) from data where name = 'token') ->> 'code',
  'INVITATION_INVALID', 'Un lien expiré est refusé'
);
reset role;
update public.invitations set expires_at = now() + interval '1 day';

-- Trop d'essais : 10 échecs, puis même un bon lien est refusé pendant une heure
select pg_temp.visit('192.0.2.2');
select public.preview_invitation('faux ' || n) from generate_series(1, 10) as n;
select is(
  (select public.preview_invitation(value) from data where name = 'token') ->> 'code',
  'TOO_MANY_ATTEMPTS', 'Après 10 échecs, tout est bloqué'
);
reset role;
select pg_temp.visit('192.0.2.3');
select is(
  (select public.preview_invitation(value) from data where name = 'token') ->> 'family_name',
  'Famille A', 'Les autres visiteurs ne sont pas bloqués'
);
reset role;
update private.failed_attempts set attempted_at = now() - interval '1 hour';
select pg_temp.visit('192.0.2.2');
select is(
  (select public.preview_invitation(value) from data where name = 'token') ->> 'family_name',
  'Famille A', 'Le blocage dure une heure'
);
reset role;
select is_empty('select * from private.failed_attempts', 'Les essais sont effacés après une heure');

select * from finish();
rollback;
