-- Tous les textes sont fictifs : aucun vrai verset ni hadith dans le dépôt public.
begin;
select plan(22);

-- Une fiche complète, à recopier en changeant un seul champ.
create temp table example as
  select * from jsonb_populate_record(null::public.daily_contents, '{
    "day_number": 1,
    "verse_ref": "EXEMPLE référence",
    "verse_text": "EXEMPLE verset",
    "verse_translation": "EXEMPLE traduction",
    "hadith_text": "EXEMPLE hadith",
    "hadith_source": "EXEMPLE source",
    "hadith_grade": "EXEMPLE degré",
    "explanation": "EXEMPLE explication",
    "action": "EXEMPLE action",
    "validated_at": "2026-01-01T00:00:00Z",
    "published_at": "2026-01-02T00:00:00Z"
  }');

create function pg_temp.add_content(changes jsonb) returns void language sql as $$
  insert into public.daily_contents
  select (jsonb_populate_record(e, changes)).* from example e;
$$;

-- Règles de publication
select lives_ok($$ select pg_temp.add_content('{}') $$, 'Une fiche complète et validée se publie');

select throws_ok(
  format('select pg_temp.add_content(%L)', jsonb_build_object('day_number', 2, field, null)),
  '23514', null, 'Publication refusée sans ' || field
)
from unnest(array[
  'verse_ref', 'verse_text', 'verse_translation', 'hadith_text', 'hadith_source',
  'explanation', 'action', 'validated_at'
]) as field;

select throws_ok(
  $$ select pg_temp.add_content('{"day_number": 2, "hadith_source": "  "}') $$,
  '23514', null, 'Une source vide ne compte pas'
);
select throws_ok(
  $$ select pg_temp.add_content('{"day_number": 2, "hadith_grade": null, "published_at": null}') $$,
  '23514', null, 'Un hadith sans degré est refusé, même en brouillon'
);
select throws_ok(
  $$ select pg_temp.add_content('{"day_number": 31}') $$,
  '23514', null, 'Il n''y a pas de jour 31'
);

-- Correction après validation
select throws_ok(
  $$ update public.daily_contents set verse_text = 'EXEMPLE changé' where day_number = 1 $$,
  '23514', null, 'Un texte validé ne change pas sans nouvelle validation'
);
select lives_ok(
  $$ update public.daily_contents set verse_text = 'EXEMPLE corrigé', validated_at = '2026-01-03'
     where day_number = 1 $$,
  'Un texte corrigé puis validé est accepté'
);

-- Droits
select pg_temp.add_content('{"day_number": 2, "published_at": null}');
select pg_temp.add_content('{"day_number": 3, "published_at": "2999-01-01T00:00:00Z"}');

set local role anon;
select results_eq(
  'select day_number::int from public.daily_contents', array[1],
  'Un visiteur voit la fiche publiée, pas le brouillon ni la fiche prévue plus tard'
);
select throws_ok(
  $$ insert into public.daily_contents (day_number) values (4) $$,
  '42501', null, 'Un visiteur ne peut pas ajouter'
);
select throws_ok(
  $$ update public.daily_contents set action = 'EXEMPLE' $$,
  '42501', null, 'Un visiteur ne peut pas modifier'
);
select throws_ok(
  $$ delete from public.daily_contents $$,
  '42501', null, 'Un visiteur ne peut pas supprimer'
);

set local role authenticated;
select results_eq(
  'select day_number::int from public.daily_contents', array[1],
  'Une personne connectée voit la même chose'
);
select throws_ok(
  $$ insert into public.daily_contents (day_number) values (4) $$,
  '42501', null, 'Une personne connectée ne peut pas ajouter'
);
select throws_ok(
  $$ update public.daily_contents set action = 'EXEMPLE' $$,
  '42501', null, 'Une personne connectée ne peut pas modifier'
);
select throws_ok(
  $$ delete from public.daily_contents $$,
  '42501', null, 'Une personne connectée ne peut pas supprimer'
);

select * from finish();
rollback;
