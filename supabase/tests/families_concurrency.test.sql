-- Deux personnes rejoignent en même temps un groupe de 5 : une seule doit entrer.
-- Il faut deux vraies connexions, donc des données enregistrées, puis effacées à la fin.
begin;
select plan(4);
create extension if not exists dblink with schema extensions;

select extensions.dblink_connect(name, format(
  'host=%s port=%s dbname=postgres user=postgres password=postgres', host(inet_server_addr()), inet_server_port()
)) from unnest(array['first', 'second']) as name;

select extensions.dblink_exec('first', $$
  delete from public.families where id = 'ffffffff-0000-0000-0000-000000000000';
  delete from auth.users where id::text like 'ffffffff-0000-0000-0000-%';
  insert into auth.users (id) select format('ffffffff-0000-0000-0000-00000000000%s', n)::uuid from generate_series(1, 7) as n;
  insert into public.profiles (id, display_name) select id, 'Exemple' from auth.users where id::text like 'ffffffff-%';
  with family as (
    insert into public.families (id, name, owner_id)
    values ('ffffffff-0000-0000-0000-000000000000', 'Exemple', 'ffffffff-0000-0000-0000-000000000001')
  )
  insert into public.family_members (user_id, family_id)
    select format('ffffffff-0000-0000-0000-00000000000%s', n)::uuid, 'ffffffff-0000-0000-0000-000000000000'
    from generate_series(1, 5) as n;
$$);

-- La première entre sans avoir terminé. La seconde essaie pendant ce temps.
select extensions.dblink_exec('first', 'begin');
select extensions.dblink_exec('first', $$ insert into public.family_members (user_id, family_id)
  values ('ffffffff-0000-0000-0000-000000000006', 'ffffffff-0000-0000-0000-000000000000') $$);
select extensions.dblink_send_query('second', $$ insert into public.family_members (user_id, family_id)
  values ('ffffffff-0000-0000-0000-000000000007', 'ffffffff-0000-0000-0000-000000000000') $$);
select pg_sleep(0.5);
select is(extensions.dblink_is_busy('second'), 1, 'La seconde attend la première');
select extensions.dblink_exec('first', 'commit');

select is_empty(
  $$ select * from extensions.dblink_get_result('second', false) as t(status text) $$, 'La seconde n''entre pas'
);
select matches(extensions.dblink_error_message('second'), 'FAMILY_FULL', 'Elle apprend que le groupe est complet');
select results_eq(
  $$ select members from extensions.dblink('first', 'select count(*) from public.family_members
     where family_id = ''ffffffff-0000-0000-0000-000000000000''') as t(members bigint) $$,
  array[6::bigint], 'Le groupe a 6 membres'
);

select extensions.dblink_exec('first', $$
  delete from public.families where id = 'ffffffff-0000-0000-0000-000000000000';
  delete from auth.users where id::text like 'ffffffff-0000-0000-0000-%';
$$);
select * from finish();
rollback;
