-- Personnes fictives : 1 et 3 dans la famille A, 2 dans la famille B, les autres sans groupe.
begin;
select plan(36);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 8) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Exemple ' || n from generate_series(1, 8) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', 'exemple' from generate_series(1, 8) as n;

-- Créer un groupe
select pg_temp.log_in(1);
select lives_ok($$ select public.create_family('Famille A') $$, 'Je crée mon groupe');
select throws_ok(
  $$ select public.create_family('Encore') $$, 'PGRST',
  '{"code" : "ALREADY_IN_FAMILY", "message" : "Vous avez déjà un groupe."}', 'Pas de deuxième groupe'
);
reset role;
select pg_temp.log_in(2);
select public.create_family('Famille B');
reset role;
insert into public.family_members (user_id, family_id)
  select pg_temp.person(3), id from public.families where name = 'Famille A';

-- Pas de groupe sans accord actif : jamais donné (4), ou retiré (5)
delete from public.consents where user_id = pg_temp.person(4);
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(5);
select pg_temp.log_in(4);
insert into public.consents (type, version) values ('autre', 'exemple');
select throws_ok($$ select public.create_family('Sans accord') $$, 'PGRST',
  '{"code" : "CONSENT_REQUIRED", "message" : "Il faut d''abord donner son accord."}', 'Sans accord, pas de groupe');
reset role;
select pg_temp.log_in(5);
select throws_ok($$ select public.create_family('Accord retiré') $$, 'PGRST',
  '{"code" : "CONSENT_REQUIRED", "message" : "Il faut d''abord donner son accord."}', 'Accord retiré, pas de groupe');
reset role;
select is_empty($$ select * from public.families where name in ('Sans accord', 'Accord retiré') $$, 'Rien n''est enregistré');

-- Propriétaire et membre de A, puis B, puis une personne sans groupe
select pg_temp.log_in(1);
select results_eq('select name, owner_id from public.families',
  $$ values ('Famille A', '00000000-0000-0000-0000-000000000001'::uuid) $$, 'J''en suis propriétaire');
reset role;
select pg_temp.log_in(3);
select results_eq('select name from public.families', array['Famille A'], 'Un membre voit seulement son groupe');
select results_eq('select display_name from public.profiles order by 1', array['Exemple 1', 'Exemple 3'],
  'Il voit les prénoms de son groupe, pas ceux des autres');
select results_eq('select count(*)::int from public.family_members', array[2], 'Il voit les membres de son groupe');
reset role;
select pg_temp.log_in(2);
select results_eq('select name from public.families', array['Famille B'], 'La famille B ne voit pas la famille A');
select results_eq('select display_name from public.profiles', array['Exemple 2'], 'Ni ses prénoms');
select results_eq('select user_id from public.family_members', $$ select '00000000-0000-0000-0000-000000000002'::uuid $$,
  'Ni ses membres');
reset role;
select pg_temp.log_in(4);
select is_empty('select * from public.families', 'Sans groupe, on ne voit aucun groupe');
select is_empty('select * from public.family_members', 'Ni aucun membre');
select results_eq('select display_name from public.profiles', array['Exemple 4'], 'Ni aucun autre prénom');

-- Personne ne contourne les fonctions
select throws_ok(query, '42501', null, 'Refusé, même connecté : ' || query)
from unnest(array[
  $$insert into public.families (name, owner_id) values ('Pirate', auth.uid())$$,
  $$insert into public.family_members (user_id, family_id) values (auth.uid(), gen_random_uuid())$$,
  $$update public.families set name = 'Pirate'$$,
  'update public.family_members set joined_at = now()',
  'delete from public.families',
  'delete from public.family_members',
  $$select private.fail('X', 'Y')$$
]) as query;

reset role;
set local role anon;
select throws_ok(query, '42501', null, 'Visiteur refusé : ' || query)
from unnest(array[
  'select * from public.families',
  'select * from public.family_members',
  $$insert into public.families (name, owner_id) values ('Pirate', gen_random_uuid())$$,
  'delete from public.family_members',
  $$select public.create_family('Pirate')$$
]) as query;
reset role;

-- Règles de la base
select throws_ok(
  $$ insert into public.family_members (user_id, family_id)
     select pg_temp.person(3), id from public.families where name = 'Famille B' $$,
  '23505', null, 'Une personne n''a qu''un seul groupe'
);
select throws_ok(
  $$ delete from public.family_members where user_id = pg_temp.person(1) $$,
  '23503', null, 'Le propriétaire ne part pas en laissant le groupe'
);
select throws_ok(
  $$ delete from auth.users where id = pg_temp.person(1) $$,
  '23503', null, 'Son compte ne se supprime pas non plus'
);
select throws_ok(
  $$ update public.families set owner_id = pg_temp.person(2) where name = 'Famille A' $$,
  '23503', null, 'Le propriétaire est toujours un membre du groupe'
);
select lives_ok(
  $$ insert into public.family_members (user_id, family_id)
     select pg_temp.person(n), f.id from generate_series(4, 7) as n, public.families f where f.name = 'Famille A' $$,
  'Un groupe accepte 6 membres'
);
select throws_ok(
  $$ insert into public.family_members (user_id, family_id)
     select pg_temp.person(8), id from public.families where name = 'Famille A' $$,
  'PGRST', '{"code" : "FAMILY_FULL", "message" : "Ce groupe a déjà 6 membres."}', 'Mais pas 7'
);
select throws_ok(
  $$ update public.family_members set family_id = (select id from public.families where name = 'Famille A')
     where user_id = pg_temp.person(2) $$,
  'PGRST', null, 'Même en changeant de groupe'
);
select lives_ok($$ delete from auth.users where id = pg_temp.person(3) $$, 'Un membre peut supprimer son compte');
delete from public.families where name = 'Famille A';
select results_eq('select count(*)::int from public.family_members', array[1], 'Supprimer un groupe retire ses membres');

select * from finish();
rollback;
