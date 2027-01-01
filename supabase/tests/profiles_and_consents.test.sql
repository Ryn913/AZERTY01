-- Personnes fictives : 1 = Exemple A, 2 = Exemple B.
begin;
select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'a@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'b@example.com');

create function pg_temp.log_in(person int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', format('{"sub": "00000000-0000-0000-0000-00000000000%s"}', person), true);
$$;

-- Exemple B, qu'Exemple A ne doit jamais voir
select pg_temp.log_in(2);
insert into public.profiles (display_name) values ('Exemple B');
insert into public.consents (type, version) values ('exemple', '1');

-- Soi-même : profil
reset role;
select pg_temp.log_in(1);
select lives_ok($$ insert into public.profiles (display_name) values ('Exemple A') $$, 'Je crée mon profil');
select lives_ok($$ update public.profiles set display_name = 'Exemple A2' $$, 'Je modifie mon prénom');
select results_eq(
  'select display_name from public.profiles', array['Exemple A2'], 'Je vois mon profil, et seulement le mien'
);
select lives_ok(
  $$ insert into public.profiles (display_name) values ('Exemple A3')
     on conflict (id) do update set display_name = excluded.display_name $$,
  'Redonner mon prénom remplace l''ancien'
);
select results_eq(
  'select display_name from public.profiles', array['Exemple A3'], 'Sans créer un deuxième profil'
);
select throws_ok(
  $$ update public.profiles set display_name = '  ' $$, '23514', null, 'Un prénom vide est refusé'
);
select throws_ok(
  $$ update public.profiles set created_at = '2000-01-01' $$, '42501', null, 'La date de création ne se change pas'
);

-- Soi-même : consentement
select lives_ok($$ insert into public.consents (type, version) values ('exemple', '1') $$, 'Je donne mon accord');
select results_eq(
  'select type, version, granted_at, withdrawn_at from public.consents',
  $$ values ('exemple', '1', now(), null::timestamptz) $$,
  'L''accord garde sa version et sa date, et je vois seulement le mien'
);
select throws_ok(
  $$ insert into public.consents (type, version) values ('exemple', '1') $$,
  '23505', null, 'Le même accord ne compte pas deux fois'
);
select throws_ok(
  $$ insert into public.consents (type, version, granted_at) values ('exemple', '2', '2000-01-01') $$,
  '42501', null, 'Je ne choisis pas la date de mon accord'
);
select throws_ok(
  $$ update public.consents set version = '2' $$, '42501', null, 'La version acceptée ne se change pas'
);
select lives_ok($$ update public.consents set withdrawn_at = '2000-01-01' $$, 'Je retire mon accord');
select results_eq(
  'select version, withdrawn_at from public.consents', $$ values ('1', now()) $$,
  'Le retrait garde la version et prend la date du serveur'
);
select is_empty(
  $$ update public.consents set withdrawn_at = null returning id $$, 'Un retrait ne s''annule pas'
);
select throws_ok($$ delete from public.consents $$, '42501', null, 'La preuve ne s''efface pas');
select lives_ok(
  $$ insert into public.consents (type, version) values ('exemple', '1') $$, 'Je peux redonner mon accord'
);

-- Une autre personne
select throws_ok(
  $$ insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-000000000002', 'Pirate') $$,
  '42501', null, 'Je ne crée pas le profil d''une autre personne'
);
select throws_ok(
  $$ insert into public.consents (user_id, type, version) values ('00000000-0000-0000-0000-000000000002', 'exemple', '2') $$,
  '42501', null, 'Je ne donne pas l''accord d''une autre personne'
);
reset role;
select results_eq(
  $$ select display_name, withdrawn_at from public.profiles join public.consents on user_id = profiles.id
     where profiles.id = '00000000-0000-0000-0000-000000000002' $$,
  $$ values ('Exemple B', null::timestamptz) $$,
  'Mes changements n''ont pas touché Exemple B'
);

-- Un visiteur sans compte
set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok(query, '42501', null, 'Visiteur refusé : ' || query)
from unnest(array[
  'select * from public.profiles',
  $$insert into public.profiles (display_name) values ('Pirate')$$,
  $$update public.profiles set display_name = 'Pirate'$$,
  'select * from public.consents',
  $$insert into public.consents (type, version) values ('exemple', '1')$$,
  'update public.consents set withdrawn_at = now()'
]) as query;

-- Suppression du compte
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-000000000001';
select is_empty('select id from public.profiles where display_name like ''Exemple A%''', 'Le profil part avec le compte');
select results_eq('select count(*)::int from public.consents', array[1], 'Les accords aussi');

select * from finish();
rollback;
