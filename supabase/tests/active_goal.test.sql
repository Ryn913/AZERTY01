-- Personnes fictives : 1 propriétaire de la famille A et 2 membre de A, 3 propriétaire de B,
-- 4 propriétaire de C, qui a retiré son accord.
begin;
select plan(28);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;
create temp table ids (name text primary key, id uuid not null);
grant select, insert on ids to authenticated, anon;
create function pg_temp.id(name text) returns uuid language sql as $$ select id from ids where ids.name = id.name $$;
create function pg_temp.choose(goal text) returns void language sql as $$
  select public.set_active_goal(pg_temp.id(goal));
$$;
-- Une ligne protégée ne donne pas d'erreur : elle est ignorée. On compte donc les lignes touchées.
create function pg_temp.touched(query text) returns int language plpgsql as $$
declare n int;
begin
  execute query;
  get diagnostics n = row_count;
  return n;
end;
$$;
create function pg_temp.rename(goal text) returns int language sql as $$
  select pg_temp.touched(format('update public.goals set end_date = end_date where id = pg_temp.id(%L)', goal));
$$;
create function pg_temp.take_part(goal text, n int) returns void language sql as $$
  insert into public.goal_parts (goal_id, part_number) values (pg_temp.id(goal), n);
$$;
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 4) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Exemple ' || n from generate_series(1, 4) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', 'exemple' from generate_series(1, 4) as n;
select pg_temp.log_in(1);
insert into ids select 'A', public.create_family('Famille A');
reset role;
select pg_temp.log_in(3);
insert into ids select 'B', public.create_family('Famille B');
reset role;
select pg_temp.log_in(4);
insert into ids select 'C', public.create_family('Famille C');
reset role;
insert into public.family_members (user_id, family_id) values (pg_temp.person(2), pg_temp.id('A'));
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(4);

-- Deux objectifs dans A, comme après un essai. Un seul dans B et dans C, et un objectif personnel.
insert into public.goals (family_id, type, title, target, start_date, end_date)
  select pg_temp.id(left(title, 1)), 'exemple', title, 30, '2027-02-08', '2027-03-09'
  from unnest(array['A1', 'A2', 'B1', 'C1']) with ordinality as new_goals (title, position) order by position;
insert into public.goals (user_id, type, title, target, start_date, end_date)
  values (pg_temp.person(1), 'exemple', 'Perso', 30, '2027-02-08', '2027-03-09');
insert into ids select g.title, g.id from public.goals as g;
insert into ids values ('Inconnu', gen_random_uuid());
update public.families set trial_ends_at = now() where id = pg_temp.id('A');
create function pg_temp.active() returns setof text language sql as $$
  select title from public.goals where is_active order by title;
$$;
select results_eq('select pg_temp.active()', array['A1', 'B1', 'C1'], 'Au départ, le premier objectif de chaque groupe est l''actif');

-- Qui ne peut pas choisir
select pg_temp.log_in(2);
select throws_ok($$ select pg_temp.choose('A2') $$, 'PGRST',
  '{"code" : "NOT_OWNER", "message" : "Seul le propriétaire du groupe peut choisir l''objectif."}', 'Un simple membre ne choisit pas');
reset role;
select pg_temp.log_in(3);
select throws_ok($$ select pg_temp.choose('A2') $$, 'PGRST', null, 'Ni le propriétaire d''un autre groupe');
reset role;
select pg_temp.log_in(4);
select throws_ok($$ select pg_temp.choose('C1') $$, 'PGRST',
  '{"code" : "CONSENT_REQUIRED", "message" : "Il faut d''abord donner son accord."}', 'Ni une personne sans accord actif');
reset role;
select pg_temp.log_in(1);
select throws_ok($$ select pg_temp.choose('Perso') $$, 'PGRST', null, 'Un objectif personnel ne se choisit pas');
select throws_ok($$ select pg_temp.choose('Inconnu') $$, 'PGRST', null, 'Ni un objectif qui n''existe pas');
reset role;
set local role anon;
select throws_ok($$ select public.set_active_goal(gen_random_uuid()) $$, '42501', null, 'Un visiteur ne choisit rien');
reset role;
select results_eq('select pg_temp.active()', array['A1', 'B1', 'C1'], 'Ces refus ne changent rien');

-- Choisir
select pg_temp.log_in(2);
select lives_ok($$ select pg_temp.take_part('A1', 1) $$, 'Un membre a pris une part dans le premier');
reset role;
select pg_temp.log_in(1);
select is(pg_temp.rename('A2'), 0, 'Avant le choix, le deuxième n''est pas modifiable');
select lives_ok($$ select pg_temp.choose('A2') $$, 'Le propriétaire choisit le deuxième');
select is(pg_temp.rename('A2'), 1, 'Il devient modifiable');
select is(pg_temp.rename('A1'), 0, 'Le premier ne l''est plus');
select lives_ok($$ select pg_temp.choose('A2') $$, 'Le choisir encore ne change rien');
reset role;
select results_eq('select pg_temp.active()', array['A2', 'B1', 'C1'], 'Un seul actif par groupe, et les autres groupes ne changent pas');
select pg_temp.log_in(2);
select results_eq($$ select title from public.goals order by title $$, array['A1', 'A2'], 'Les deux restent visibles');
select results_eq($$ select part_number from public.goal_parts where goal_id = pg_temp.id('A1') $$, array[1], 'Avec leurs parts');
select lives_ok($$ select pg_temp.take_part('A2', 1) $$, 'On prend des parts dans celui qui est choisi');
select throws_ok($$ select pg_temp.take_part('A1', 2) $$, '42501', null, 'Et plus dans l''autre');
reset role;

-- Changer d'avis, même quand l'actif est supprimé
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.choose('A1') $$, 'Le propriétaire peut changer d''avis');
select is(pg_temp.rename('A1'), 1, 'Le premier redevient modifiable');
select is(pg_temp.touched($$ delete from public.goals where id = pg_temp.id('A1') $$), 1, 'Il peut le supprimer');
select lives_ok($$ select pg_temp.choose('A2') $$, 'Puis choisir celui qui reste');
select is(pg_temp.rename('A2'), 1, 'Qui devient modifiable');
reset role;

-- Le retour au Premium, puis au gratuit
update public.families set trial_ends_at = now() + interval '7 days' where id = pg_temp.id('A');
select pg_temp.log_in(1);
insert into public.goals (family_id, type, title, target, start_date, end_date)
  values (pg_temp.id('A'), 'exemple', 'A3', 30, '2027-02-08', '2027-03-09');
insert into ids select g.title, g.id from public.goals as g where g.title = 'A3';
select is(pg_temp.rename('A2') + pg_temp.rename('A3'), 2, 'Avec le Premium, tous sont modifiables');
reset role;
update public.families set trial_ends_at = now() where id = pg_temp.id('A');
select pg_temp.log_in(1);
select is(pg_temp.rename('A2'), 1, 'De retour au gratuit, l''objectif choisi reste modifiable');
select is(pg_temp.rename('A3'), 0, 'Et lui seul');
select throws_ok($$ update public.goals set is_active = true $$, '42501', null, 'Le choix passe seulement par la fonction');
reset role;

select * from finish();
rollback;
