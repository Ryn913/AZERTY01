-- Personnes fictives : 1 propriétaire de la famille A et 2 membre de A, 3 sans groupe ni profil.
-- Tout ce qui est propre à une personne contient « privé-1 », « privé-2 » ou « privé-3 ».
begin;
select plan(19);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;

-- Une nouvelle table liée à une personne doit entrer dans le fichier, puis dans cette liste.
select results_eq(
  $$ select distinct (n.nspname || '.' || c.relname) collate "C" as name
     from pg_constraint as k join pg_class as c on c.oid = k.conrelid join pg_namespace as n on n.oid = c.relnamespace
     where k.contype = 'f' and n.nspname in ('public', 'private')
       and k.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass, 'public.family_members'::regclass)
     order by name $$,
  $$ select name collate "C" from unnest(array[
       'private.trials', 'public.consents', 'public.families', 'public.family_members', 'public.goal_parts',
       'public.goal_progress', 'public.goals', 'public.iftar_meals', 'public.profiles', 'public.push_subscriptions'
     ]) as name $$,
  'Toutes les tables liées à une personne sont connues de export_my_data()'
);

insert into auth.users (id, email, raw_user_meta_data)
  select pg_temp.person(n), format('privé-%s@exemple.test', n), json_build_object('name', 'Nom privé-' || n)::jsonb
  from generate_series(1, 3) as n;
insert into auth.sessions (id, user_id, created_at, user_agent, ip)
  select gen_random_uuid(), pg_temp.person(n), now(), 'Navigateur privé-' || n, ('192.0.2.' || n)::inet
  from generate_series(1, 3) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Prénom privé-' || n from generate_series(1, 2) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', 'privé-' || n from generate_series(1, 2) as n;
create temp table ids (name text primary key, id uuid not null);
grant insert on ids to authenticated;
select pg_temp.log_in(1);
insert into ids select 'A', public.create_family('Famille A');
reset role;
insert into public.family_members (user_id, family_id) select pg_temp.person(2), id from ids where name = 'A';
insert into private.trials (user_id) values (pg_temp.person(1));

insert into public.push_subscriptions (user_id, endpoint, public_key, auth_key)
  select pg_temp.person(n), 'https://fcm.googleapis.com/privé-' || n, repeat('a', 87), repeat('a', 22) from generate_series(1, 2) as n;
insert into public.goals (user_id, family_id, type, title, target, start_date, end_date) values
  (pg_temp.person(1), null, 'pages', 'Objectif privé-1', 300, '2027-02-08', '2027-03-09'),
  (pg_temp.person(2), null, 'pages', 'Objectif privé-2', 200, '2027-02-08', '2027-03-09'),
  (null, (select id from ids where name = 'A'), 'juz', 'Commun', 30, '2027-02-08', '2027-03-09');
insert into ids select title, id from public.goals;
insert into public.goal_progress (goal_id, user_id, date, amount)
  select ids.id, pg_temp.person(n), '2027-02-08', 10 + n from generate_series(1, 2) as n join ids on ids.name = 'Objectif privé-' || n;
insert into public.goal_parts (goal_id, part_number, assigned_to)
  select id, 20 + n, pg_temp.person(n) from ids, generate_series(1, 2) as n where name = 'Commun';
update public.goal_parts set completed_at = now() where part_number = 22;
insert into public.iftar_meals (family_id, date, cook_id, menu, notes)
  select id, '2027-02-08'::date + n, pg_temp.person(n), 'Menu privé-' || n, 'Note sur privé-' || (3 - n)
  from ids, generate_series(1, 2) as n where name = 'A';

create temp table files (n int primary key, content json);
grant select, insert on files to authenticated;
select pg_temp.log_in(1);
insert into files select 1, public.export_my_data();
reset role;
select pg_temp.log_in(2);
insert into files select 2, public.export_my_data();
reset role;
select pg_temp.log_in(3);
insert into files select 3, public.export_my_data();
reset role;

-- Rien ne manque
create function pg_temp.file(n int) returns jsonb language sql as $$ select content::jsonb from files where files.n = file.n $$;
select is(pg_temp.file(2) -> 'compte' ->> 'e-mail', 'privé-2@exemple.test', 'L''adresse e-mail');
select is(pg_temp.file(2) -> 'compte' -> 'transmis par Google', '{"name": "Nom privé-2"}', 'Ce que Google a transmis');
select is(pg_temp.file(2) -> 'appareils connectés' -> 0 ->> 'adresse IP', '192.0.2.2', 'Les appareils connectés');
select is(pg_temp.file(2) -> 'appareils avec notifications' -> 0 ->> 'adresse d''envoi', 'https://fcm.googleapis.com/privé-2', 'Ceux avec notifications');
select is(pg_temp.file(2) ->> 'prénom', 'Prénom privé-2', 'Le prénom');
select is(pg_temp.file(2) -> 'accords' -> 0 ->> 'version', 'privé-2', 'Les accords');
select is((pg_temp.file(2) -> 'groupe familial') - 'arrivée le', '{"nom": "Famille A", "propriétaire": false}', 'Le groupe');
select is(pg_temp.file(2) -> 'objectifs personnels' -> 0 ->> 'nom', 'Objectif privé-2', 'Les objectifs personnels');
select is(pg_temp.file(2) -> 'lectures notées',
  '[{"objectif": "Objectif privé-2", "jour": "2027-02-08", "quantité": 12, "unité": "pages"}]', 'Les lectures notées');
select is(pg_temp.file(2) -> 'parts prises',
  jsonb_build_array(jsonb_build_object('objectif', 'Commun', 'part', 22, 'lue le', now())), 'Les parts prises dans l''objectif commun');
select is(pg_temp.file(2) -> 'repas à préparer', '[{"jour": "2027-02-10", "menu": "Menu privé-2"}]', 'Les repas à préparer');
select ok(pg_temp.file(1) ->> 'essai gratuit commencé le' is not null and pg_temp.file(2) ->> 'essai gratuit commencé le' is null,
  'L''essai, pour la personne qui l''a commencé');

-- Rien des autres
select is_empty(
  $$ select files.n, other from files, generate_series(1, 3) as other
     where other <> files.n and (content::text like '%privé-' || other || '%' or content::text like '%' || pg_temp.person(other) || '%'
       or content::text like '%192.0.2.' || other || '%') $$,
  'Aucun fichier ne contient une donnée d''une autre personne, même d''un proche'
);
select is_empty($$ select n from files where content::text like '%Note sur%' $$, 'Ni les notes des repas, écrites par tout le groupe');

-- Sans profil, ou sans accord actif
select is(pg_temp.file(3) -> 'compte' ->> 'e-mail', 'privé-3@exemple.test', 'Un compte sans profil récupère aussi ses données');
select is(pg_temp.file(3) -> 'parts prises', '[]', 'Une partie vide reste une liste');
update public.consents set withdrawn_at = now() where user_id = pg_temp.person(2);
select pg_temp.log_in(2);
select ok((public.export_my_data() -> 'accords' -> 0 ->> 'retiré le') is not null, 'Sans accord actif, le fichier reste disponible');
reset role;

set local role anon;
select throws_ok('select public.export_my_data()', '42501', null, 'Un visiteur n''a pas de fichier');
reset role;

select * from finish();
rollback;
