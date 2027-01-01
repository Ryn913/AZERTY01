-- Personnes fictives : 1 propriétaire de la famille A et 2 membre de A, 3 propriétaire de B et 5 membre de B,
-- 4 propriétaire de C, qui a retiré son accord.
begin;
select plan(26);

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

create temp table data (name text primary key, id uuid);
grant all on data to anon, authenticated;
select pg_temp.log_in(1);
insert into data select 'A', public.create_family('Famille A');
reset role;
select pg_temp.log_in(3);
insert into data select 'B', public.create_family('Famille B');
reset role;
select pg_temp.log_in(4);
insert into data select 'C', public.create_family('Famille C');
reset role;
insert into public.family_members (user_id, family_id) select pg_temp.person(2), id from data where name = 'A';
insert into public.family_members (user_id, family_id) select pg_temp.person(5), id from data where name = 'B';
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(4);

-- Qui ne peut pas commencer
select pg_temp.log_in(2);
select throws_ok($$ select public.start_trial(id) from data where name = 'A' $$, 'PGRST',
  '{"code" : "NOT_OWNER", "message" : "Seul le propriétaire peut commencer l''essai."}', 'Un simple membre ne commence pas l''essai');
reset role;
select pg_temp.log_in(3);
select throws_ok($$ select public.start_trial(id) from data where name = 'A' $$, 'PGRST', null,
  'Ni le propriétaire d''un autre groupe');
reset role;
select pg_temp.log_in(4);
select throws_ok($$ select public.start_trial(id) from data where name = 'C' $$, 'PGRST',
  '{"code" : "CONSENT_REQUIRED", "message" : "Il faut d''abord donner son accord."}', 'Ni une personne sans accord actif');
reset role;
set local role anon;
select throws_ok('select public.start_trial(gen_random_uuid())', '42501', null, 'Ni un visiteur');
select throws_ok('select * from private.trials', '42501', null, 'Un visiteur ne voit pas qui a fait un essai');
reset role;
select is_empty('select * from public.families where trial_ends_at is not null', 'Ces refus ne donnent rien…');
select is_empty('select * from private.trials', '… et n''usent pas l''essai');

-- Commencer
select pg_temp.log_in(1);
select results_eq($$ select public.start_trial(id) from data where name = 'A' $$, $$ values (now() + interval '7 days') $$,
  'Le propriétaire commence un essai de 7 jours');
select results_eq('select trial_ends_at from public.families', $$ values (now() + interval '7 days') $$, 'La date de fin est notée');
select ok((select private.is_premium(id) from data where name = 'A'), 'Le groupe est Premium');
select throws_ok(query, '42501', null, 'Refusé, même au propriétaire : ' || query)
from unnest(array[
  'select * from private.trials',
  'delete from private.trials',
  $$update public.families set trial_ends_at = now() + interval '1 year'$$
]) as query;
select throws_ok($$ select public.start_trial(id) from data where name = 'A' $$, 'PGRST',
  '{"code" : "TRIAL_USED", "message" : "L''essai gratuit a déjà été utilisé."}', 'Recommencer pendant l''essai est refusé');
reset role;
select pg_temp.log_in(2);
select results_eq('select trial_ends_at from public.families', $$ values (now() + interval '7 days') $$, 'Les membres voient la date de fin');
reset role;
select pg_temp.log_in(3);
select results_eq('select trial_ends_at from public.families', array[null::timestamptz], 'L''essai ne vaut que pour ce groupe');
reset role;

-- La fin des 7 jours
insert into public.goals (family_id, type, title, target, start_date, end_date)
  select id, 'exemple', 'Commun ' || n, 30, '2027-02-08', '2027-03-09' from data, generate_series(1, 2) as n where name = 'A';
update public.families set trial_ends_at = now() where name = 'Famille A';
select pg_temp.log_in(1);
select ok((select not private.is_premium(id) from data where name = 'A'), 'Après 7 jours, le groupe n''est plus Premium');
select results_eq('select title from public.goals order by title', array['Commun 1', 'Commun 2'], 'Rien n''est effacé');
select results_eq('select count(*)::int from public.family_members', array[2], 'Le groupe garde ses membres');
select throws_ok($$ select public.start_trial(id) from data where name = 'A' $$, 'PGRST', null, 'L''essai ne recommence pas');

-- Ni avec un autre groupe, ni en donnant le groupe
select lives_ok($$ select public.delete_family(id) from data where name = 'A' $$, 'Le propriétaire supprime son groupe');
update data set id = public.create_family('Nouveau') where name = 'A';
select throws_ok($$ select public.start_trial(id) from data where name = 'A' $$, 'PGRST',
  '{"code" : "TRIAL_USED", "message" : "L''essai gratuit a déjà été utilisé."}', 'Pas de deuxième essai avec un autre groupe');
reset role;
select pg_temp.log_in(3);
select lives_ok($$ select public.start_trial(id) from data where name = 'B' $$, 'Un autre propriétaire commence le sien');
select lives_ok($$ select public.transfer_family(id, '00000000-0000-0000-0000-000000000005') from data where name = 'B' $$,
  'Puis donne son groupe');
reset role;
select pg_temp.log_in(5);
select throws_ok($$ select public.start_trial(id) from data where name = 'B' $$, 'PGRST', null,
  'Le nouveau propriétaire ne relance pas l''essai du groupe');
reset role;

-- Supprimer un compte efface aussi cette trace
delete from auth.users where id = pg_temp.person(3);
select results_eq('select user_id from private.trials', $$ values (pg_temp.person(1)) $$, 'La trace de l''essai part avec le compte');

select * from finish();
rollback;
