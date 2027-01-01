-- Personnes fictives : 1 refuse, 2 refuse après un enregistrement coupé, 3 a déjà un profil, 4 ne fait rien.
begin;
select plan(7);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 4) as n;
insert into public.consents (user_id, type, version) values (pg_temp.person(2), 'exemple', '1');
insert into public.profiles (id, display_name) values (pg_temp.person(3), 'Exemple 3');

select pg_temp.log_in(1);
select lives_ok($$ select public.cancel_sign_up() $$, 'Je refuse : mon compte est effacé');
select lives_ok($$ select public.cancel_sign_up() $$, 'Réessayer ne fait pas d''erreur');
reset role;

select pg_temp.log_in(2);
select lives_ok($$ select public.cancel_sign_up() $$, 'Je refuse après un enregistrement coupé');
reset role;

select pg_temp.log_in(3);
select throws_ok(
  $$ select public.cancel_sign_up() $$, 'PGRST',
  '{"code" : "PROFILE_EXISTS", "message" : "Ce compte est déjà utilisé."}', 'Un compte déjà utilisé n''est pas effacé'
);
reset role;

select results_eq(
  $$ select id from auth.users where id::text like '00000000-0000-0000-0000-00000000000%' order by id $$,
  $$ values (pg_temp.person(3)), (pg_temp.person(4)) $$,
  'Seuls les comptes qui ont refusé sont partis'
);
select is_empty($$ select id from public.consents where user_id = pg_temp.person(2) $$, 'L''accord part avec le compte');

set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.cancel_sign_up() $$, '42501', null, 'Un visiteur ne peut rien effacer');

select * from finish();
rollback;
