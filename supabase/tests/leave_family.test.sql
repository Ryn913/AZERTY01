-- Personnes fictives : 1 propriétaire de la famille A, 2 et 3 membres de A, 4 propriétaire de B, 5 membre de B.
begin;
select plan(42);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 5) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Exemple ' || n from generate_series(1, 5) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', 'exemple' from generate_series(1, 5) as n;

create temp table data (name text primary key, value text);
grant all on data to anon, authenticated;

select pg_temp.log_in(1);
insert into data select 'A', public.create_family('Famille A');
insert into data select 'token', public.create_invitation(value::uuid) from data where name = 'A';
reset role;
select pg_temp.log_in(4);
insert into data select 'B', public.create_family('Famille B');
reset role;
insert into public.family_members (user_id, family_id)
  select pg_temp.person(n), value::uuid from data, unnest(array[2, 3]) as n where name = 'A';
insert into public.family_members (user_id, family_id) select pg_temp.person(5), value::uuid from data where name = 'B';

-- Un objectif commun à A, et un objectif personnel de 2. Chacun de 2 et 3 a une part terminée et une en cours.
insert into public.goals (id, family_id, type, title, target, start_date, end_date)
  select 'aaaaaaaa-0000-0000-0000-000000000000', value::uuid, 'exemple', 'Commun', 30, '2027-02-08', '2027-03-09'
  from data where name = 'A';
insert into public.goals (id, user_id, type, title, target, start_date, end_date)
  values ('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.person(2), 'exemple', 'Personnel', 30, '2027-02-08', '2027-03-09');
insert into public.goal_parts (goal_id, part_number, assigned_to, completed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1, pg_temp.person(2), now()),
  ('aaaaaaaa-0000-0000-0000-000000000000', 2, pg_temp.person(2), null),
  ('aaaaaaaa-0000-0000-0000-000000000000', 3, pg_temp.person(3), now()),
  ('aaaaaaaa-0000-0000-0000-000000000000', 4, pg_temp.person(3), null);
insert into public.goal_progress (goal_id, user_id, date, amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.person(2), '2027-02-08', 1),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.person(3), '2027-02-08', 1),
  ('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.person(2), '2027-02-08', 1);

-- Un simple membre, puis le propriétaire d'un autre groupe
select pg_temp.log_in(2);
select throws_ok(
  format('select public.%s from data where name = ''A''', request), 'PGRST',
  format('{"code" : "NOT_OWNER", "message" : "%s"}', message), 'Refusé à un simple membre : ' || request
) from (values
  ('remove_member(value::uuid, ''00000000-0000-0000-0000-000000000003'')', 'Seul le propriétaire du groupe peut retirer un membre.'),
  ('remove_member(value::uuid, ''00000000-0000-0000-0000-000000000001'')', 'Seul le propriétaire du groupe peut retirer un membre.'),
  ('transfer_family(value::uuid, ''00000000-0000-0000-0000-000000000002'')', 'Seul le propriétaire peut donner le groupe.'),
  ('delete_family(value::uuid)', 'Seul le propriétaire peut supprimer le groupe.')
) as refused (request, message);
reset role;
select pg_temp.log_in(4);
select throws_ok(
  format('select public.%s from data where name = ''A''', request), 'PGRST', null, 'Refusé au propriétaire d''un autre groupe : ' || request
) from unnest(array[
  'remove_member(value::uuid, ''00000000-0000-0000-0000-000000000003'')',
  'transfer_family(value::uuid, ''00000000-0000-0000-0000-000000000004'')',
  'delete_family(value::uuid)'
]) as request;
select lives_ok(
  $$ select public.remove_member(value::uuid, '00000000-0000-0000-0000-000000000003') from data where name = 'B' $$,
  'Retirer de son groupe une personne d''un autre groupe…'
);
reset role;
select results_eq(
  $$ select count(*)::int from public.family_members, data where name = 'A' and family_id = value::uuid $$, array[3],
  '… ne change rien pour elle'
);

-- Un visiteur
set local role anon;
select throws_ok(format('select public.%s', request), '42501', null, 'Visiteur refusé : ' || request)
from unnest(array[
  'leave_family(gen_random_uuid())',
  'remove_member(gen_random_uuid(), gen_random_uuid())',
  'transfer_family(gen_random_uuid(), gen_random_uuid())',
  'delete_family(gen_random_uuid())'
]) as request;
reset role;

-- Le propriétaire ne laisse pas le groupe sans propriétaire
select pg_temp.log_in(1);
select throws_ok(
  format('select public.%s from data where name = ''A''', request), 'PGRST',
  '{"code" : "OWNER_CANNOT_LEAVE", "message" : "Il faut d''abord donner le groupe à un autre membre, ou le supprimer."}',
  'Refusé au propriétaire : ' || request
) from unnest(array[
  'leave_family(value::uuid)',
  'remove_member(value::uuid, ''00000000-0000-0000-0000-000000000001'')'
]) as request;
select throws_ok(
  $$ select public.transfer_family(value::uuid, '00000000-0000-0000-0000-000000000005') from data where name = 'A' $$, 'PGRST',
  '{"code" : "NOT_MEMBER", "message" : "Cette personne ne fait pas partie du groupe."}', 'Le groupe se donne seulement à un membre'
);
select results_eq('select owner_id from public.families', $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$,
  'Après ces refus, le propriétaire est le même');
select results_eq('select count(*)::int from public.invitations where revoked_at is null', array[1], 'Et le lien marche encore');
reset role;

-- Un membre part
select pg_temp.log_in(2);
select lives_ok($$ select public.leave_family(value::uuid) from data where name = 'B' $$, 'Partir d''un groupe qui n''est pas le sien…');
select results_eq('select name from public.families', array['Famille A'], '… ne change rien');
select lives_ok($$ select public.leave_family(value::uuid) from data where name = 'A' $$, 'Un membre part');
select is_empty(query, 'Aussitôt, il ne voit plus rien du groupe : ' || query)
from unnest(array[
  'select * from public.families',
  'select * from public.family_members',
  'select * from public.goals where family_id is not null',
  'select * from public.goal_parts',
  $$select * from public.profiles where display_name <> 'Exemple 2'$$
]) as query;
select results_eq('select amount from public.goal_progress', array[1], 'Il garde son objectif personnel et son avancée');
select lives_ok($$ select public.leave_family(value::uuid) from data where name = 'A' $$, 'Recommencer ne donne pas d''erreur');
reset role;
select results_eq(
  'select part_number, assigned_to, completed_at is not null from public.goal_parts order by part_number',
  $$ values (1, null::uuid, true), (3, pg_temp.person(3), true), (4, pg_temp.person(3), false) $$,
  'Sa part terminée reste sans nom, l''autre redevient libre, et celles des autres ne changent pas'
);
select results_eq(
  $$ select user_id from public.goal_progress where goal_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$,
  $$ values (pg_temp.person(3)) $$, 'Son avancée dans l''objectif commun est effacée'
);

-- Le propriétaire retire un membre
select pg_temp.log_in(1);
select lives_ok(
  $$ select public.remove_member(value::uuid, '00000000-0000-0000-0000-000000000003') from data where name = 'A' $$,
  'Le propriétaire retire un membre'
);
select results_eq('select user_id from public.family_members', $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$,
  'Il ne reste que lui');
reset role;
select pg_temp.log_in(3);
select is_empty('select * from public.families', 'La personne retirée ne voit plus le groupe');
select is((select public.accept_invitation(value) ->> 'code' from data where name = 'token'), 'INVITATION_INVALID',
  'Elle ne revient pas avec l''ancien lien');
reset role;

-- Le propriétaire donne le groupe, puis part
insert into public.family_members (user_id, family_id) select pg_temp.person(2), value::uuid from data where name = 'A';
select pg_temp.log_in(1);
select lives_ok(
  $$ select public.transfer_family(value::uuid, '00000000-0000-0000-0000-000000000002') from data where name = 'A' $$,
  'Le propriétaire donne le groupe à un membre'
);
select throws_ok(
  $$ select public.remove_member(value::uuid, '00000000-0000-0000-0000-000000000002') from data where name = 'A' $$,
  'PGRST', null, 'Il n''a plus les droits du propriétaire'
);
select lives_ok($$ select public.leave_family(value::uuid) from data where name = 'A' $$, 'Il peut partir');
reset role;

-- Le nouveau propriétaire supprime le groupe
select pg_temp.log_in(2);
select lives_ok($$ select public.delete_family(value::uuid) from data where name = 'A' $$, 'Le nouveau propriétaire supprime le groupe');
reset role;
select results_eq('select name from public.families', array['Famille B'], 'L''autre groupe reste');
select results_eq('select title from public.goals', array['Personnel'], 'Les objectifs communs sont effacés, pas les personnels');

-- Partir sans accord actif
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(5);
select pg_temp.log_in(5);
select lives_ok($$ select public.leave_family(value::uuid) from data where name = 'B' $$, 'Partir reste possible après avoir retiré son accord');
select is_empty('select * from public.families', 'Et le groupe n''est plus visible');
reset role;

select * from finish();
rollback;
