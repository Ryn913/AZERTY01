-- Une fiche par jour de Ramadan. L'équipe écrit, tout le monde lit ce qui est publié.
create table public.daily_contents (
  day_number smallint primary key check (day_number between 1 and 30),
  verse_ref text check (verse_ref ~ '\S'),
  verse_text text check (verse_text ~ '\S'), -- en arabe
  verse_translation text check (verse_translation ~ '\S'),
  hadith_text text check (hadith_text ~ '\S'),
  hadith_source text check (hadith_source ~ '\S'),
  hadith_grade text check (hadith_grade ~ '\S'),
  explanation text check (explanation ~ '\S'),
  action text check (action ~ '\S'),
  validated_at timestamptz,
  published_at timestamptz,

  constraint hadith_has_grade check (hadith_text is null or hadith_grade is not null),
  constraint published_is_complete_and_validated check (
    published_at is null
    or num_nulls(
      verse_ref, verse_text, verse_translation, hadith_text, hadith_source, hadith_grade,
      explanation, action, validated_at
    ) = 0
  )
);

-- La validation porte sur un texte précis : le modifier demande une nouvelle validation.
create function public.require_new_validation() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  not_text constant text[] := array['day_number', 'validated_at', 'published_at'];
begin
  if new.validated_at = old.validated_at and to_jsonb(new) - not_text <> to_jsonb(old) - not_text then
    raise exception 'Texte modifié : il faut une nouvelle date de validation, ou la retirer'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger require_new_validation
  before update on public.daily_contents
  for each row execute function public.require_new_validation();

alter table public.daily_contents enable row level security;

create policy "Tout le monde lit les fiches publiées"
  on public.daily_contents for select to anon, authenticated
  using (published_at <= now());

grant select on public.daily_contents to anon, authenticated;
