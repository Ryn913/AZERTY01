-- Personnes fictives : 1 (propriétaire) et 2 dans la famille A, 3 propriétaire de la famille B, 4 sans groupe.
-- La famille A commence un essai. La famille B reste gratuite.
begin;
select plan(63);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;

-- Lisible par tous : les tests visent aussi ce qu'on ne doit pas voir.
create temp table ids (name text primary key, id uuid not null default gen_random_uuid());
grant select, insert on ids to authenticated, anon;
create function pg_temp.id(name text) returns uuid language sql as $$ select id from ids where ids.name = id.name $$;

-- Sans RETURNING ni ON CONFLICT : ils appliquent aussi la règle de lecture, qui cacherait un trou dans celle d'écriture.
create function pg_temp.add_meal(family text, date date, menu text, cook uuid default null) returns void language sql as $$
  insert into public.iftar_meals (family_id, date, menu, cook_id) values (pg_temp.id(family), date, menu, cook);
$$;
create function pg_temp.add_item(family text, label text) returns void language sql as $$
  insert into public.shopping_items (family_id, label) values (pg_temp.id(family), label);
$$;
create function pg_temp.replace_meal(family text, date date, menu text, cook uuid) returns void language sql as $$
  insert into public.iftar_meals (family_id, date, menu, cook_id) values (pg_temp.id(family), date, menu, cook)
    on conflict (family_id, date) do update -- comme l'API
    set family_id = excluded.family_id, date = excluded.date, menu = excluded.menu, cook_id = excluded.cook_id;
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

-- Aucune écriture dans la famille A
create function pg_temp.cannot_write(who text) returns setof text language plpgsql as $$
declare
  name text;
begin
  return next throws_ok($q$ select pg_temp.add_meal('A', '2027-02-20', 'Pirate') $q$, '42501', null, who || ' n''ajoute aucun repas');
  return next throws_ok($q$ select pg_temp.add_item('A', 'Pirate') $q$, '42501', null, who || ' n''ajoute aucun article');
  return next is(pg_temp.touched($q$ update public.iftar_meals set menu = 'Pirate' where family_id = pg_temp.id('A') $q$), 0,
    who || ' ne modifie aucun repas');
  return next is(pg_temp.touched($q$ update public.shopping_items set checked_at = now() where family_id = pg_temp.id('A') $q$), 0,
    who || ' ne coche aucun article');
  foreach name in array array['iftar_meals', 'shopping_items'] loop
    return next is(pg_temp.touched(format('delete from public.%I where family_id = pg_temp.id(''A'')', name)), 0,
      format('%s n''efface rien (%s)', who, name));
  end loop;
end;
$$;
create function pg_temp.sees_nothing(who text) returns setof text language plpgsql as $$
declare
  name text;
begin
  foreach name in array array['iftar_meals', 'shopping_items'] loop
    return next is_empty(format('select * from public.%I where family_id = pg_temp.id(''A'')', name),
      format('%s ne voit rien (%s)', who, name));
  end loop;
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
select pg_temp.log_in(3);
insert into ids values ('B', public.create_family('Famille B'));
reset role;
insert into public.family_members (user_id, family_id) values (pg_temp.person(2), pg_temp.id('A'));

-- Sans Premium
select pg_temp.log_in(1);
select pg_temp.cannot_write('Un groupe jamais Premium');
select lives_ok($$ select public.start_trial(pg_temp.id('A')) $$, 'L''essai commence');

-- Pendant l'essai : tous les membres, pas seulement le propriétaire
select lives_ok($$ select pg_temp.add_meal('A', '2027-02-08', 'Menu exemple', pg_temp.person(2)) $$, 'Le propriétaire ajoute un repas');
reset role;
select pg_temp.log_in(2);
select throws_ok($$ select pg_temp.add_meal('A', '2027-02-08', 'Deuxième') $$, '23505', null, 'Un seul repas par jour et par groupe');
select lives_ok($$ select pg_temp.replace_meal('A', '2027-02-08', 'Menu changé', pg_temp.person(2)) $$, 'Un membre change le repas du jour');
select lives_ok($$ select pg_temp.replace_meal('A', '2027-02-09', 'Autre jour', null) $$, 'Et ajoute celui d''un autre jour');
select lives_ok($$ select pg_temp.add_item('A', 'Article exemple') $$, 'Un membre ajoute un article');
reset role;
select pg_temp.log_in(1);
select results_eq('select date, menu, cook_id from public.iftar_meals order by date',
  $$ values ('2027-02-08'::date, 'Menu changé', pg_temp.person(2)), ('2027-02-09', 'Autre jour', null) $$,
  'Toute la famille voit les changements');
select results_eq('select label, checked_at from public.shopping_items', $$ values ('Article exemple', null::timestamptz) $$,
  'Et la liste de courses');

-- Cocher
select is(pg_temp.touched($$ update public.shopping_items set checked_at = '2020-01-01' $$), 1, 'Un membre coche l''article d''un autre');
select results_eq('select checked_at from public.shopping_items', 'select now()', 'La date vient du serveur');
select is(pg_temp.touched('update public.shopping_items set checked_at = null'), 1, 'On peut décocher');
select results_eq('select checked_at from public.shopping_items', array[null::timestamptz], 'L''article n''est plus coché');
reset role;
insert into public.shopping_items (family_id, label, checked_at) values (pg_temp.id('A'), 'Déjà coché', '2027-01-01');
select pg_temp.log_in(2);
select lives_ok($$ update public.shopping_items set checked_at = now() where label = 'Déjà coché' $$, 'Cocher une deuxième fois ne gêne pas');
select results_eq($$ select checked_at from public.shopping_items where label = 'Déjà coché' $$, $$ values ('2027-01-01'::timestamptz) $$,
  'La première date reste');

-- Ce que même un membre Premium ne peut pas faire
select throws_ok($$ select pg_temp.add_meal('A', '2027-02-10', 'Exemple', pg_temp.person(3)) $$, '23503', null,
  'Seul un membre du groupe cuisine');
select throws_ok($$ select pg_temp.add_meal('A', '2027-02-10', ' ') $$, '23514', null, 'Un menu vide est refusé');
select throws_ok($$ select pg_temp.add_meal('A', '2027-02-10', repeat('a', 201)) $$, '23514', null, 'Un menu trop long aussi');
select throws_ok($$ select pg_temp.add_item('A', ' ') $$, '23514', null, 'Un article sans nom aussi');
select throws_ok($$ select pg_temp.add_meal('B', '2027-02-10', 'Pirate') $$, '42501', null, 'Ni repas dans un autre groupe');
select throws_ok($$ select pg_temp.add_item('B', 'Pirate') $$, '42501', null, 'Ni article dans un autre groupe');
select throws_ok($$ update public.iftar_meals set family_id = pg_temp.id('B') where date = '2027-02-09' $$, '42501', null,
  'Un repas ne change pas de groupe');
select throws_ok($$ update public.shopping_items set family_id = pg_temp.id('B') $$, '42501', null, 'Ni un article');
reset role;

-- Hors du groupe
select pg_temp.log_in(3);
select pg_temp.sees_nothing('Un autre groupe');
select pg_temp.cannot_write('Un autre groupe');
reset role;
select pg_temp.log_in(4);
select pg_temp.sees_nothing('Une personne sans groupe');
select pg_temp.cannot_write('Une personne sans groupe');
reset role;
set local role anon;
select throws_ok(query, '42501', null, 'Refusé à un visiteur : ' || query)
from unnest(array[
  'select * from public.iftar_meals',
  'select * from public.shopping_items',
  'delete from public.iftar_meals',
  'delete from public.shopping_items'
]) as query;
reset role;

-- Après l'essai : tout se lit, rien ne change
update public.families set trial_ends_at = now() where id = pg_temp.id('A');
select pg_temp.log_in(2);
select results_eq('select count(*)::int from public.iftar_meals', array[2], 'Après l''essai, le planning reste lisible');
select results_eq('select count(*)::int from public.shopping_items', array[2], 'Et les courses aussi');
select pg_temp.cannot_write('Après l''essai, un membre');
reset role;
update public.families set trial_ends_at = now() + interval '1 day' where id = pg_temp.id('A');

-- Sans accord actif
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(2);
select pg_temp.log_in(2);
select throws_ok($$ select pg_temp.add_meal('A', '2027-02-11', 'Exemple') $$, '42501', null, 'Sans accord, aucun repas ne s''enregistre');
select throws_ok($$ select pg_temp.add_item('A', 'Exemple') $$, '42501', null, 'Ni aucun article');
select throws_ok($$ update public.iftar_meals set menu = 'Exemple' $$, '42501', null, 'Ni aucun changement');
select is(pg_temp.touched($$ delete from public.iftar_meals where date = '2027-02-09' $$), 1, 'Effacer reste possible');
reset role;

-- Départs
delete from public.family_members where user_id = pg_temp.person(2);
select results_eq('select menu, cook_id from public.iftar_meals', $$ values ('Menu changé', null::uuid) $$,
  'Si le cuisinier part, le repas reste sans cuisinier');
select pg_temp.log_in(1);
select lives_ok($$ select public.delete_family(pg_temp.id('A')) $$, 'Le propriétaire supprime le groupe');
reset role;
select is_empty('select family_id from public.iftar_meals union all select family_id from public.shopping_items',
  'Le planning et les courses partent avec le groupe');

select * from finish();
rollback;
