-- Règles valables pour toute la base, y compris les tables ajoutées plus tard.
begin;
select plan(5);

select is_empty(
  $$ select relname from pg_class
     where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind in ('r', 'p') and not relrowsecurity $$,
  'RLS est activé sur toutes les tables'
);

select is_empty(
  $$ select proname from pg_proc
     where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosecdef
       and not coalesce(array_to_string(proconfig, ',') like '%search_path=%', false) $$,
  'Les fonctions à droits élevés fixent leur search_path'
);

-- Une nouvelle table et une nouvelle fonction, sans aucun droit donné.
create table public.example_table (id bigint generated always as identity);
create function public.example_function() returns int language sql return 1;

select is_empty(
  $$ select grantee, privilege_type from information_schema.role_table_grants
     where table_name = 'example_table' and grantee in ('PUBLIC', 'anon', 'authenticated') $$,
  'Une nouvelle table est fermée aux visiteurs et aux personnes connectées'
);
select is_empty(
  $$ select r from unnest(array['anon', 'authenticated']) as r
     where has_sequence_privilege(r, 'public.example_table_id_seq', 'usage, select, update') $$,
  'Son compteur aussi'
);
select is_empty(
  $$ select r from unnest(array['anon', 'authenticated']) as r
     where has_function_privilege(r, 'public.example_function()', 'execute') $$,
  'Une nouvelle fonction aussi'
);

select * from finish();
rollback;
