-- Personnes fictives : 1 et 2, du même groupe, 3 sans accord actif.
begin;
select plan(22);

create function pg_temp.person(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-0000-00000000000%s', n)::uuid;
$$;
create function pg_temp.log_in(n int) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n))::text, true);
$$;
create function pg_temp.save(endpoint text, letter text default 'a') returns void language sql as $$
  select public.save_push_subscription(endpoint, repeat(letter, 87), repeat(letter, 22));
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
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id) select pg_temp.person(n) from generate_series(1, 3) as n;
insert into public.profiles (id, display_name) select pg_temp.person(n), 'Exemple ' || n from generate_series(1, 3) as n;
insert into public.consents (user_id, type, version) select pg_temp.person(n), 'account', '1' from generate_series(1, 2) as n;
select pg_temp.log_in(1);
select public.create_family('Famille A');
reset role;
insert into public.family_members (user_id, family_id) select pg_temp.person(2), id from public.families;

-- Inscrire un appareil
select pg_temp.log_in(1);
select lives_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/un') $$, 'J''inscris mon appareil');
select lives_ok($$ select pg_temp.save('https://web.push.apple.com/un') $$, 'Et un deuxième, chez Apple');
select lives_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/un', 'b') $$, 'Réinscrire le même appareil ne fait pas d''erreur');
select results_eq(
  'select endpoint, left(public_key, 1) from public.push_subscriptions order by endpoint',
  $$ values ('https://fcm.googleapis.com/fcm/send/un', 'b'), ('https://web.push.apple.com/un', 'a') $$,
  'Je vois mes deux appareils, avec les dernières clés'
);
select lives_ok($$ select pg_temp.save('https://updates.push.services.mozilla.com/wpush/v2/un') $$, 'Chez Mozilla');
select lives_ok($$ select pg_temp.save('https://wns2-par02p.notify.windows.com/w/?token=un') $$, 'Chez Microsoft');

-- Seulement vers les services connus
select throws_ok(format('select pg_temp.save(%L)', address), '23514', null, 'Adresse refusée : ' || address)
  from unnest(array[
    'http://fcm.googleapis.com/un', 'https://exemple.test/un', 'https://127.0.0.1/un',
    'https://fcm.googleapis.com.exemple.test/un', 'https://exemple.test#.push.apple.com/un',
    'https://exemple.test/?.notify.windows.com/un', 'https://a@exemple.test/un'
  ]) as address;

-- Les droits
select pg_temp.log_in(2);
select is_empty('select id from public.push_subscriptions', 'Un proche ne voit pas mes appareils');
select is(pg_temp.touched('delete from public.push_subscriptions'), 0, 'Ni ne les retire');
select throws_ok(
  $$ insert into public.push_subscriptions (user_id, endpoint, public_key, auth_key)
     values ('00000000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/deux', repeat('a', 87), repeat('a', 22)) $$,
  '42501', null, 'On n''inscrit pas un appareil au nom d''un autre'
);
select pg_temp.save('https://web.push.apple.com/un');
reset role;
select is(
  (select user_id from public.push_subscriptions where endpoint = 'https://web.push.apple.com/un'), pg_temp.person(2),
  'Un téléphone prêté passe à la personne qui se connecte dessus'
);

-- 10 appareils au plus
select pg_temp.log_in(2);
select pg_temp.save('https://fcm.googleapis.com/numero/' || n) from generate_series(1, 10) as n;
select results_eq(
  $$ select count(*)::int, bool_or(endpoint like '%/un') from public.push_subscriptions $$, 'values (10, false)',
  'Le onzième appareil remplace le plus ancien'
);

-- Retirer l'accord
update public.consents set withdrawn_at = now();
select is_empty('select id from public.push_subscriptions', 'Retirer l''accord retire aussi les appareils');
reset role;
select isnt_empty('select id from public.push_subscriptions', 'Mais pas ceux des autres');
select pg_temp.log_in(3);
select throws_ok(
  $$ select pg_temp.save('https://fcm.googleapis.com/trois') $$, 'PGRST',
  '{"code" : "CONSENT_REQUIRED", "message" : "Il faut d''abord donner son accord."}', 'Sans accord, aucun appareil n''est inscrit'
);
reset role;

set local role anon;
select throws_ok('select id from public.push_subscriptions', '42501', null, 'Un visiteur ne voit rien');
reset role;

select * from finish();
rollback;
