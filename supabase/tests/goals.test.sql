-- Personnes fictives : 1 (propriétaire) et 3 dans la famille A, 2 dans la famille B, 4 sans groupe.
begin;
select plan(88);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;

-- Noms des groupes et des objectifs, lisibles par tous : les tests visent aussi ce qu'on ne doit pas voir.
create temp table ids (name text primary key, id uuid not null default gen_random_uuid());
grant select, insert on ids to authenticated, anon;
create function pg_temp.id(name text) returns uuid language sql as $$ select id from ids where ids.name = id.name $$;

-- Sans RETURNING ni ON CONFLICT : ils appliquent aussi la règle de lecture, qui cacherait un trou dans celle d'écriture.
create function pg_temp.add_goal(title text, user_id uuid, family_id uuid) returns void language sql as $$
  insert into public.goals (user_id, family_id, type, title, target, start_date, end_date)
    values (user_id, family_id, 'exemple', title, 30, '2027-02-08', '2027-03-09');
  insert into ids select g.title, g.id from public.goals as g where g.title = add_goal.title;
$$;
create function pg_temp.take_part(goal text, n int) returns void language sql as $$
  insert into public.goal_parts (goal_id, part_number) values (pg_temp.id(goal), n);
$$;
create function pg_temp.note(goal text, amount int) returns void language sql as $$
  insert into public.goal_progress (goal_id, date, amount) values (pg_temp.id(goal), '2027-02-08', amount);
$$;
create function pg_temp.correct_note(goal text, amount int) returns void language sql as $$
  insert into public.goal_progress (goal_id, date, amount) values (pg_temp.id(goal), '2027-02-08', amount)
    on conflict (goal_id, user_id, date) do update
    set goal_id = excluded.goal_id, date = excluded.date, amount = excluded.amount; -- comme l'API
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

-- Rien à lire, rien à écrire
create function pg_temp.is_shut_out(who text, goal text) returns setof text language plpgsql as $$
declare
  name text;
begin
  foreach name in array array['goals', 'goal_parts', 'goal_progress'] loop
    return next is_empty(format('select * from public.%I where %I = pg_temp.id(%L)',
      name, case name when 'goals' then 'id' else 'goal_id' end, goal), format('%s ne voit pas « %s » (%s)', who, goal, name));
  end loop;
  return next is(pg_temp.touched(format('update public.goals set title = ''Pirate'' where id = pg_temp.id(%L)', goal)), 0,
    format('%s ne modifie pas « %s »', who, goal));
  return next is(pg_temp.touched(format('delete from public.goals where id = pg_temp.id(%L)', goal)), 0,
    format('%s ne supprime pas « %s »', who, goal));
  return next throws_ok(format('select pg_temp.take_part(%L, 9)', goal), '42501', null, format('%s n''y prend aucune part', who));
  return next throws_ok(format('select pg_temp.note(%L, 9)', goal), '42501', null, format('%s n''y note rien', who));
end;
$$;

-- Sans cela, un refus pourrait venir de l'outil de test et non de la base.
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 4) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Exemple ' || n from generate_series(1, 4) as n;
select pg_temp.log_in(1);
insert into ids values ('A', public.create_family('Famille A'));
reset role;
select pg_temp.log_in(2);
insert into ids values ('B', public.create_family('Famille B'));
reset role;
insert into public.family_members (user_id, family_id) values (pg_temp.person(3), pg_temp.id('A'));

-- À une personne ou à un groupe, jamais aux deux
select throws_ok($$ select pg_temp.add_goal('Les deux', pg_temp.person(1), pg_temp.id('A')) $$, '23514', null,
  'Un objectif n''est pas à une personne et à un groupe');
select throws_ok($$ select pg_temp.add_goal('Personne', null, null) $$, '23514', null, 'Ni à personne');

-- Sans essai ni abonnement : aucun objectif, ni personnel ni commun
update public.families set trial_ends_at = now() + interval '7 days' where id = pg_temp.id('A');
select pg_temp.log_in(2);
select throws_ok($$ select pg_temp.add_goal('Perso B', auth.uid(), null) $$, '42501', null, 'Sans Premium, pas d''objectif personnel');
select throws_ok($$ select pg_temp.add_goal('Commun B', null, pg_temp.id('B')) $$, '42501', null, 'Ni commun');
reset role;
select pg_temp.log_in(4);
select throws_ok($$ select pg_temp.add_goal('Perso 4', auth.uid(), null) $$, '42501', null, 'Sans groupe, pas d''objectif');
reset role;
-- La famille B aussi est à l'essai : ses refus viennent donc des droits, pas de l'offre.
update public.families set trial_ends_at = now() + interval '7 days' where id = pg_temp.id('B');

-- Objectif personnel : à moi seul
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.add_goal('Perso', auth.uid(), null) $$, 'Pendant l''essai, je crée un objectif');
select lives_ok($$ select pg_temp.note('Perso', 4) $$, 'Je note mon avancée');
select lives_ok($$ select pg_temp.take_part('Perso', 1) $$, 'Je prends une part');
select is(pg_temp.touched($$ update public.goals set title = 'Perso !' where title = 'Perso' $$), 1, 'Je le modifie');
select throws_ok($$ select pg_temp.add_goal('Pour un autre', pg_temp.person(3), null) $$, '42501', null,
  'Pas d''objectif au nom d''un autre');
reset role;
select pg_temp.log_in(3);
select pg_temp.is_shut_out('Un membre de ma famille', 'Perso');
reset role;
select pg_temp.log_in(4);
select pg_temp.is_shut_out('Une personne sans groupe', 'Perso');
reset role;

-- Objectif commun : à toute la famille, géré par le propriétaire du groupe
select pg_temp.log_in(3);
select throws_ok($$ select pg_temp.add_goal('Pirate', null, pg_temp.id('A')) $$, '42501', null, 'Un membre ne crée pas d''objectif commun');
reset role;
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.add_goal('Commun', null, pg_temp.id('A')) $$, 'Le propriétaire, si');
select lives_ok($$ select pg_temp.add_goal('Commun 2', null, pg_temp.id('A')) $$, 'Et même plusieurs');
select throws_ok($$ select pg_temp.add_goal('Pirate', null, pg_temp.id('B')) $$, '42501', null, 'Mais pas dans une autre famille');
reset role;
select pg_temp.log_in(3);
select results_eq('select title from public.goals order by title', array['Commun', 'Commun 2'], 'Un membre voit les objectifs communs');
select lives_ok($$ select pg_temp.take_part('Commun', n) from generate_series(1, 3) as n $$, 'Il prend trois parts');
select lives_ok($$ select pg_temp.note('Commun', 1) $$, 'Il note son avancée');
select lives_ok($$ select pg_temp.correct_note('Commun', 2) $$, 'Il la corrige');
select is(pg_temp.touched($$ update public.goals set title = 'Pirate' $$), 0, 'Il ne modifie pas les objectifs communs');
select is(pg_temp.touched('delete from public.goals'), 0, 'Il ne les supprime pas');
reset role;
select pg_temp.log_in(1);
select results_eq($$ select amount from public.goal_progress where goal_id = pg_temp.id('Commun') $$, array[2],
  'Le propriétaire voit l''avancée des membres');
select is(pg_temp.touched($$ update public.goals set title = 'Commun !' where title = 'Commun' $$), 1, 'Il modifie l''objectif');
reset role;
select pg_temp.log_in(2);
select pg_temp.is_shut_out('Une autre famille', 'Commun');
reset role;
select pg_temp.log_in(4);
select pg_temp.is_shut_out('Une personne sans groupe', 'Commun');
reset role;

-- Les parts et l'avancée des autres
select pg_temp.log_in(1);
select throws_ok($$ select pg_temp.take_part('Commun', 1) $$, '23505', null, 'Une part n''est pas prise deux fois');
select throws_ok($$ select pg_temp.take_part('Commun', 31) $$, '42501', null, 'Pas de part au-delà de l''objectif');
select is(pg_temp.touched('update public.goal_parts set completed_at = now() where part_number = 2'), 0, 'Personne ne coche ma part');
select is(pg_temp.touched('delete from public.goal_parts where part_number = 2'), 0, 'Personne ne la rend à ma place');
select is(pg_temp.touched('update public.goal_progress set amount = 9 where user_id <> auth.uid()'), 0, 'Personne ne change mon avancée');
select is(pg_temp.touched('delete from public.goal_progress where user_id <> auth.uid()'), 0, 'Personne ne l''efface');
reset role;
select pg_temp.log_in(3);
select is(pg_temp.touched($$ update public.goal_parts set completed_at = '2000-01-01' where part_number = 1 $$), 1, 'Je coche ma part');
select results_eq('select completed_at from public.goal_parts where part_number = 1', array[now()], 'À la date du serveur');
select is(pg_temp.touched('update public.goal_parts set completed_at = null where part_number = 1'), 1, 'Je peux la décocher');
select results_eq('select assigned_to from public.goal_parts where part_number = 1', array[pg_temp.person(3)], 'Elle reste à moi');
update public.goal_parts set completed_at = now() where part_number = 1;
select is(pg_temp.touched('delete from public.goal_parts where part_number = 3'), 1, 'Je rends une part');
select throws_ok($$ update public.goal_progress set goal_id = pg_temp.id('Perso') $$, '42501', null,
  'Mon avancée ne se déplace pas vers l''objectif d''un autre');
reset role;
select pg_temp.log_in(1);
select throws_ok('update public.goals set target = 1 where family_id is not null', 'PGRST',
  '{"code" : "PART_TAKEN", "message" : "Une part au-delà de ce nombre est déjà prise."}', 'Réduire l''objectif n''efface pas une part prise');
select lives_ok('update public.goals set target = 2 where family_id is not null', 'Sinon, on peut le réduire');
select throws_ok(query, '42501', null, 'Refusé, même au propriétaire : ' || query)
from unnest(array[
  'update public.goals set family_id = null, user_id = auth.uid()',
  $$update public.families set trial_ends_at = now() + interval '1 year'$$,
  'update public.goal_parts set assigned_to = auth.uid()',
  $$insert into public.goal_parts (goal_id, part_number, completed_at) values (pg_temp.id('Perso'), 5, '2000-01-01')$$
]) as query;
reset role;

-- Visiteur
set local role anon;
select throws_ok(query, '42501', null, 'Visiteur refusé : ' || query)
from unnest(array[
  'select * from public.goals',
  'select * from public.goal_parts',
  'select * from public.goal_progress',
  $$select pg_temp.add_goal('Pirate', pg_temp.person(1), null)$$
]) as query;
reset role;

-- Après l'essai : on voit tout et on peut effacer, mais on ne crée ni ne modifie plus rien
update public.families set trial_ends_at = now() where id = pg_temp.id('A');
select pg_temp.log_in(1);
select results_eq('select title from public.goals order by title', array['Commun !', 'Commun 2', 'Perso !'], 'Après l''essai, tout reste visible');
select throws_ok($$ select pg_temp.add_goal('Nouveau', auth.uid(), null) $$, '42501', null, 'Plus de nouvel objectif');
select is(pg_temp.touched($$ update public.goals set title = 'X' $$), 0, 'Aucun objectif n''est modifiable');
select throws_ok($$ select pg_temp.take_part('Perso', 2) $$, '42501', null, 'On ne prend plus de part');
select is(pg_temp.touched('update public.goal_parts set completed_at = now()'), 0, 'On ne coche plus rien');
select throws_ok($$ select pg_temp.note('Commun', 5) $$, '42501', null, 'On ne note plus rien');
select is(pg_temp.touched('update public.goal_progress set amount = 9'), 0, 'On ne corrige plus rien');
select is(pg_temp.touched('delete from public.goal_progress'), 1, 'On efface son avancée');
select is(pg_temp.touched('delete from public.goal_parts'), 1, 'On rend sa part');
select is(pg_temp.touched($$ delete from public.goals where title in ('Perso !', 'Commun 2') $$), 2, 'On supprime ses objectifs et ceux du groupe');
reset role;
update public.families set trial_ends_at = now() + interval '7 days' where id = pg_temp.id('A');

-- Changer de groupe, puis supprimer son compte
update public.family_members set family_id = pg_temp.id('B') where user_id = pg_temp.person(3);
select pg_temp.log_in(3);
select is(pg_temp.touched('update public.goal_parts set completed_at = now()'), 0, 'Un ancien membre ne coche plus rien');
select is(pg_temp.touched('update public.goal_progress set amount = 9'), 0, 'Et ne change plus son avancée');
select pg_temp.add_goal('Perso 3', auth.uid(), null), pg_temp.take_part('Perso 3', 1), pg_temp.note('Perso 3', 1);
reset role;
select lives_ok('delete from auth.users where id = pg_temp.person(3)', 'Un compte est supprimé');
select is_empty($$ select * from public.goals where title = 'Perso 3' $$, 'Ses objectifs personnels partent avec lui');
select results_eq($$ select part_number, assigned_to from public.goal_parts where goal_id = pg_temp.id('Commun') $$,
  $$ values (1, null::uuid) $$, 'Ses parts terminées restent, sans nom ; les autres sont libérées');
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.take_part('Commun', 2) $$, 'La part libérée peut être reprise');
reset role;

select * from finish();
rollback;
