-- Personnes fictives : 1 (propriétaire) et 3 dans la famille A, 2 dans la famille B, 4 sans groupe.
begin;
select plan(108);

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
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', 'exemple' from generate_series(1, 4) as n;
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

-- Objectif personnel : à moi seul
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.add_goal('Perso', auth.uid(), null) $$, 'Je crée un objectif');
select lives_ok($$ select pg_temp.add_goal('Perso 2', auth.uid(), null) $$, 'Et un autre, même sans Premium');
select lives_ok($$ select pg_temp.note('Perso', 4) $$, 'Je note mon avancée');
select lives_ok($$ select pg_temp.take_part('Perso', 1) $$, 'Je prends une part');
select is(pg_temp.touched($$ update public.goals set title = 'Modifié' where title = 'Perso 2' $$), 1, 'Je le modifie');
select is(pg_temp.touched($$ delete from public.goals where title = 'Modifié' $$), 1, 'Je le supprime');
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
select throws_ok($$ select pg_temp.add_goal('Pirate', null, pg_temp.id('B')) $$, '42501', null, 'Mais pas dans une autre famille');
reset role;
select pg_temp.log_in(3);
select results_eq($$ select title from public.goals $$, array['Commun'], 'Un membre voit l''objectif');
select lives_ok($$ select pg_temp.take_part('Commun', n) from generate_series(1, 3) as n $$, 'Il prend trois parts');
select lives_ok($$ select pg_temp.note('Commun', 1) $$, 'Il note son avancée');
select lives_ok($$ select pg_temp.correct_note('Commun', 2) $$, 'Il la corrige');
select is(pg_temp.touched($$ update public.goals set title = 'Pirate' $$), 0, 'Il ne modifie pas l''objectif');
select is(pg_temp.touched('delete from public.goals'), 0, 'Il ne le supprime pas');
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
reset role;

-- Sans Premium : un seul objectif commun
select pg_temp.log_in(1);
select throws_ok($$ select pg_temp.add_goal('Commun 2', null, pg_temp.id('A')) $$, '42501', null, 'Pas de deuxième objectif commun');
reset role;
-- Pendant l'essai : plusieurs
update public.families set trial_ends_at = now() + interval '7 days' where id = pg_temp.id('A');
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.add_goal('Commun 2', null, pg_temp.id('A')) $$, 'Pendant l''essai, si');
reset role;
select pg_temp.log_in(3);
select lives_ok($$ select pg_temp.take_part('Commun 2', 1) $$, 'On y prend des parts');
select lives_ok($$ select pg_temp.note('Commun 2', 1) $$, 'On y note son avancée');
reset role;
select pg_temp.log_in(2);
select lives_ok($$ select pg_temp.add_goal('Commun B', null, pg_temp.id('B')) $$, 'L''autre famille a son objectif');
select throws_ok($$ select pg_temp.add_goal('Commun B2', null, pg_temp.id('B')) $$, '42501', null, 'L''essai ne vaut que pour une famille');
reset role;
-- Après l'essai : tout reste visible, un seul reste modifiable
update public.families set trial_ends_at = now() where id = pg_temp.id('A');
select pg_temp.log_in(3);
select results_eq('select title from public.goals order by title', array['Commun !', 'Commun 2'], 'Après l''essai, tout reste visible');
select throws_ok($$ select pg_temp.take_part('Commun 2', 2) $$, '42501', null, 'On n''y prend plus de part');
select is(pg_temp.touched($$ update public.goal_parts set completed_at = now() where goal_id = pg_temp.id('Commun 2') $$), 0, 'On n''y coche plus rien');
select is(pg_temp.touched($$ delete from public.goal_parts where goal_id = pg_temp.id('Commun 2') $$), 0, 'On n''y rend plus rien');
select throws_ok($$ select pg_temp.correct_note('Commun 2', 5) $$, '42501', null, 'On n''y corrige plus rien');
select is(pg_temp.touched($$ delete from public.goal_progress where goal_id = pg_temp.id('Commun 2') $$), 0, 'On n''y efface plus rien');
select lives_ok($$ select pg_temp.correct_note('Commun', 3) $$, 'On avance toujours dans le premier');
reset role;

-- Personne ne contourne la limite
select pg_temp.log_in(1);
select throws_ok($$ select pg_temp.note('Commun 2', 5) $$, '42501', null, 'Un autre membre n''y note rien non plus');
select is(pg_temp.touched($$ update public.goals set title = 'X' where title = 'Commun 2' $$), 0, 'Même le propriétaire ne modifie plus le deuxième');
select is(pg_temp.touched($$ delete from public.goals where title = 'Commun 2' $$), 0, 'Ni ne le supprime');
select is(pg_temp.touched($$ update public.goals set title = 'Commun !' where title = 'Commun !' $$), 1, 'Il modifie toujours le premier');
select throws_ok(query, '42501', null, 'Refusé, même au propriétaire : ' || query)
from unnest(array[
  'update public.goals set is_active = true',
  'update public.goals set family_id = null, user_id = auth.uid()',
  $$update public.families set trial_ends_at = now() + interval '1 year'$$,
  'update public.goal_parts set assigned_to = auth.uid()'
]) as query;
reset role;
select throws_ok($$ update public.goals set is_active = true where family_id = pg_temp.id('A') $$, '23505', null,
  'La base refuse deux objectifs actifs');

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

-- Changer de groupe
update public.family_members set family_id = pg_temp.id('B') where user_id = pg_temp.person(3);
select pg_temp.log_in(3);
select is(pg_temp.touched('update public.goal_parts set completed_at = now()'), 0, 'Un ancien membre ne coche plus rien');
select is(pg_temp.touched('update public.goal_progress set amount = 9'), 0, 'Et ne change plus son avancée');
reset role;

-- Sans accord actif : rien ne s'enregistre, mais on peut lire et effacer
select pg_temp.log_in(4);
select pg_temp.add_goal('Perso 4', auth.uid(), null), pg_temp.take_part('Perso 4', 1), pg_temp.note('Perso 4', 1);
select pg_temp.add_goal('À effacer', auth.uid(), null);
update public.consents set withdrawn_at = now();
insert into public.consents (type, version) values ('autre', 'exemple'); -- un autre accord ne compte pas
select throws_ok(query, '42501', null, 'Refusé sans accord : ' || query)
from unnest(array[
  $$select pg_temp.add_goal('Sans accord', auth.uid(), null)$$,
  $$update public.goals set title = 'Sans accord'$$,
  $$select pg_temp.take_part('Perso 4', 2)$$,
  'update public.goal_parts set completed_at = now()',
  $$select pg_temp.note('À effacer', 1)$$,
  $$select pg_temp.correct_note('Perso 4', 2)$$,
  'update public.goal_progress set amount = 2'
]) as query;
select results_eq('select title from public.goals order by title', array['À effacer', 'Perso 4'], 'Sans accord, on voit ses objectifs');
select is(pg_temp.touched($$ delete from public.goals where title = 'À effacer' $$), 1, 'Et on peut les effacer');
insert into public.consents (type, version) values ('account', 'exemple');
select lives_ok($$ select pg_temp.correct_note('Perso 4', 2) $$, 'Avec un nouvel accord, tout remarche');
update public.consents set withdrawn_at = now() where type = 'account';
reset role;

-- Si la réponse se perd, réessayer ne crée pas un deuxième objectif
create function pg_temp.add_known_goal() returns void language sql as $$
  insert into public.goals (id, user_id, type, title, target, start_date, end_date)
    values (pg_temp.person(9), auth.uid(), 'exemple', 'Perso 1', 30, '2027-02-08', '2027-03-09');
$$;
grant execute on function pg_temp.add_known_goal() to authenticated;
select pg_temp.log_in(1);
select lives_ok('select pg_temp.add_known_goal()', 'L''application choisit l''identifiant');
select throws_ok('select pg_temp.add_known_goal()', '23505', null, 'Le même objectif n''est pas créé deux fois');
reset role;

-- Supprimer, même sans accord
select lives_ok('delete from auth.users where id in (pg_temp.person(3), pg_temp.person(4))', 'Deux comptes sont supprimés');
select is_empty($$ select * from public.goals where title = 'Perso 4' $$, 'Un objectif personnel part avec son compte');
select results_eq($$ select part_number, assigned_to from public.goal_parts where goal_id = pg_temp.id('Commun') $$,
  $$ values (1, null::uuid) $$, 'Une part terminée reste, sans nom ; les autres sont libérées');
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.take_part('Commun', 2) $$, 'La part libérée peut être reprise');
select is(pg_temp.touched('delete from public.goals where is_active'), 1, 'Le propriétaire supprime l''objectif commun');
select lives_ok($$ select pg_temp.add_goal('Nouveau', null, pg_temp.id('A')) $$, 'Il peut alors en créer un autre');
reset role;

select * from finish();
rollback;
