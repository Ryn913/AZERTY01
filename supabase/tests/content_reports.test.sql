-- Textes et personne fictifs. Fiche 1 publiée, 2 prévue pour demain, 3 en brouillon.
begin;
select plan(24);

create function pg_temp.visit(ip text) returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true),
    set_config('request.headers', json_build_object('x-forwarded-for', ip)::text, true);
$$;
create function pg_temp.log_in() returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001"}', true);
$$;

insert into public.daily_contents
  select n, 'EXEMPLE', 'EXEMPLE', 'EXEMPLE', 'EXEMPLE', 'EXEMPLE', 'EXEMPLE', 'EXEMPLE', 'EXEMPLE', now(), published_at
  from (values (1, now()), (2, now() + interval '1 day'), (3, null)) as example (n, published_at);

-- Envoyer sans compte, lire dans l'équipe
select pg_temp.visit('192.0.2.1');
select lives_ok($$ select public.report_content(1, 'EXEMPLE faute') $$, 'Un visiteur envoie un signalement');
reset role;
select results_eq(
  'select day_number::int, message, created_at from public.content_reports',
  $$ values (1, 'EXEMPLE faute', now()) $$, 'L''équipe le lit'
);
select columns_are(
  'public', 'content_reports', array['id', 'day_number', 'message', 'created_at'],
  'Il ne dit pas de qui il vient'
);

-- Personne d'autre ne lit, et personne n'écrit sans passer par la fonction
create temp table forbidden (query text);
insert into forbidden values
  ('select * from public.content_reports'),
  ($$insert into public.content_reports (day_number, message) values (1, 'EXEMPLE')$$),
  ($$update public.content_reports set message = 'EXEMPLE'$$),
  ('delete from public.content_reports'),
  ('select * from private.recent_reports');
grant select on forbidden to anon, authenticated;

select pg_temp.visit('192.0.2.1');
select throws_ok(query, '42501', null, 'Visiteur refusé : ' || query) from forbidden;
reset role;
select pg_temp.log_in();
select throws_ok(query, '42501', null, 'Personne connectée refusée : ' || query) from forbidden;
reset role;

-- Seulement sur une fiche publiée, avec un vrai message
select pg_temp.visit('192.0.2.1');
select throws_ok(
  format('select public.report_content(%s, %L)', day, 'EXEMPLE'), 'PGRST',
  '{"code" : "CONTENT_NOT_FOUND", "message" : "Cette fiche n''est pas publiée."}', name
)
from (values (2, 'Pas avant la publication'), (3, 'Ni sur un brouillon'), (4, 'Ni sans fiche')) as example (day, name);
select throws_ok($$ select public.report_content(1, '  ') $$, '23514', null, 'Un message vide est refusé');
select throws_ok(
  $$ select public.report_content(1, repeat('a', 1001)) $$, '23514', null, 'Un message trop long aussi'
);
reset role;

-- Envois répétés : 10 par heure
select pg_temp.visit('192.0.2.2');
select lives_ok(
  $$ select public.report_content(1, 'EXEMPLE ' || n) from generate_series(1, 10) as n $$, '10 envois passent'
);
select throws_ok(
  $$ select public.report_content(1, 'EXEMPLE 11') $$, 'PGRST',
  '{"code" : "TOO_MANY_REPORTS", "message" : "Trop de signalements. Réessayez dans une heure."}',
  'Le suivant est refusé'
);
reset role;
select pg_temp.log_in();
select lives_ok(
  $$ select public.report_content(1, 'EXEMPLE') $$, 'Une personne connectée a son propre compteur, même à cette adresse'
);
reset role;
select pg_temp.visit('192.0.2.3');
select lives_ok($$ select public.report_content(1, 'EXEMPLE') $$, 'Les autres visiteurs ne sont pas bloqués');
reset role;
update private.recent_reports set sent_at = now() - interval '1 hour';
select pg_temp.visit('192.0.2.2');
select lives_ok($$ select public.report_content(1, 'EXEMPLE') $$, 'Le blocage dure une heure');
reset role;
select results_eq(
  'select count(*)::int from private.recent_reports', array[1], 'Les anciennes empreintes sont effacées'
);

select * from finish();
rollback;
