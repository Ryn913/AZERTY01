-- Personnes fictives : 1 propriétaire de la famille A, 2 membre de A, 3 sans groupe, 4 qui refuse l'accord.
-- Tout ce qui est propre à une personne contient « privé-1 », « privé-2 »…
begin;
select plan(15);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;
-- Cherche une personne dans toutes les tables, y compris celles de la connexion et celles ajoutées plus tard.
create function pg_temp.traces(n int) returns setof text language plpgsql as $$
declare
  place text;
  is_found boolean;
begin
  for place in
    select format('%I.%I', s.nspname, c.relname) from pg_class as c join pg_namespace as s on s.oid = c.relnamespace
      where s.nspname in ('auth', 'public', 'private') and c.relkind in ('r', 'p')
  loop
    execute format('select exists (select from %s as entry where entry::text like any ($1))', place) into is_found
      using array[
        '%' || pg_temp.person(n) || '%',
        '%privé-' || n || '%',
        '%' || encode(private.hash(pg_temp.person(n)::text), 'hex') || '%'
      ];
    if is_found then
      return next place;
    end if;
  end loop;
end;
$$;

insert into auth.users (id, email) select pg_temp.person(n), format('privé-%s@exemple.test', n) from generate_series(1, 4) as n;
insert into auth.sessions (id, user_id) select gen_random_uuid(), pg_temp.person(n) from generate_series(1, 4) as n;
insert into auth.audit_log_entries (id, payload)
  select gen_random_uuid(), json_build_object('actor_id', pg_temp.person(n), 'actor_username', format('privé-%s@exemple.test', n))
  from generate_series(1, 4) as n;
insert into auth.flow_state (id, user_id, auth_code, code_challenge_method, code_challenge, provider_type, authentication_method)
  select gen_random_uuid(), pg_temp.person(n), 'exemple-' || n, 's256', 'exemple', 'google', 'oauth' from generate_series(1, 4) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Prénom privé-' || n from generate_series(1, 3) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', '1' from generate_series(1, 3) as n;
insert into public.push_subscriptions (user_id, endpoint, public_key, auth_key)
  values (pg_temp.person(2), 'https://fcm.googleapis.com/privé-2', repeat('a', 87), repeat('a', 22));
insert into private.trials (user_id) values (pg_temp.person(2));
insert into private.failed_attempts (who) values (private.hash(pg_temp.person(2)::text));
insert into private.recent_reports (who) values (private.hash(pg_temp.person(2)::text));

create temp table ids (name text primary key, id uuid not null);
grant insert on ids to authenticated;
select pg_temp.log_in(1);
insert into ids select 'A', public.create_family('Famille A');
reset role;
insert into public.family_members (user_id, family_id) select pg_temp.person(2), id from ids where name = 'A';
insert into public.goals (user_id, family_id, type, title, target, start_date, end_date) values
  (pg_temp.person(2), null, 'pages', 'Objectif privé-2', 200, '2027-02-08', '2027-03-09'),
  (null, (select id from ids where name = 'A'), 'juz', 'Commun', 30, '2027-02-08', '2027-03-09');
insert into ids select title, id from public.goals;
insert into public.goal_progress (goal_id, user_id, date, amount)
  select id, pg_temp.person(2), '2027-02-08', 10 from ids where name in ('Objectif privé-2', 'Commun');
insert into public.goal_parts (goal_id, part_number, assigned_to)
  select id, part, pg_temp.person(2) from ids, generate_series(1, 2) as part where name = 'Commun';
update public.goal_parts set completed_at = now() where part_number = 1;
insert into public.iftar_meals (family_id, date, cook_id, menu)
  select id, '2027-02-08', pg_temp.person(2), 'Menu' from ids where name = 'A';

select set_eq('select pg_temp.traces(2)', array[
  'auth.users', 'auth.sessions', 'auth.audit_log_entries', 'auth.flow_state',
  'public.profiles', 'public.consents', 'public.family_members', 'public.goals', 'public.goal_progress',
  'public.goal_parts', 'public.iftar_meals', 'public.push_subscriptions', 'private.trials', 'private.failed_attempts', 'private.recent_reports'
], 'Avant : la personne est trouvée partout où elle est');
create temp table before as select n, pg_temp.traces(n) as place from unnest(array[1, 3]) as n;

select pg_temp.log_in(1);
select throws_ok(
  'select public.delete_my_account()', 'PGRST',
  '{"code" : "OWNER_CANNOT_LEAVE", "message" : "Il faut d''abord donner le groupe à un autre membre, ou le supprimer."}',
  'Le propriétaire doit d''abord donner ou supprimer son groupe'
);
reset role;

update public.consents set withdrawn_at = now() where user_id = pg_temp.person(2);
select pg_temp.log_in(2);
select lives_ok('select public.delete_my_account()', 'Je supprime mon compte, même sans accord actif');
select lives_ok('select public.delete_my_account()', 'Réessayer ne fait pas d''erreur');
reset role;

select is_empty('select pg_temp.traces(2)', 'Après : plus aucune trace dans aucune table');
select results_eq(
  'select n, pg_temp.traces(n) as place from unnest(array[1, 3]) as n order by n, place', 'select * from before order by n, place',
  'Rien n''a changé pour les autres, ni pour le propriétaire refusé'
);
select results_eq(
  'select part_number, assigned_to, completed_at is not null from public.goal_parts', 'values (1, null::uuid, true)',
  'La part lue reste, sans nom. L''autre redevient libre'
);
select results_eq('select cook_id, menu from public.iftar_meals', $$ values (null::uuid, 'Menu') $$, 'Le repas reste, sans cuisinier');

-- Après avoir supprimé son groupe, le propriétaire peut partir
select pg_temp.log_in(1);
select lives_ok($$ select public.delete_family(id) from public.families $$, 'Le propriétaire supprime son groupe');
select lives_ok('select public.delete_my_account()', 'Puis il supprime son compte');
reset role;
select is_empty('select pg_temp.traces(1)', 'Plus aucune trace de lui');

select pg_temp.log_in(4);
select lives_ok('select public.cancel_sign_up()', 'Refuser l''accord');
reset role;
select is_empty('select pg_temp.traces(4)', 'Efface aussi toutes les traces');

set local role anon;
select throws_ok('select public.delete_my_account()', '42501', null, 'Un visiteur ne peut rien supprimer');
reset role;
select pg_temp.log_in(3);
select throws_ok($$ select private.erase_account('00000000-0000-0000-0000-000000000001') $$, '42501', null, 'Personne ne supprime le compte d''un autre');
reset role;

select * from finish();
rollback;
