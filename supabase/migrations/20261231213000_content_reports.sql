-- Erreurs signalées dans les fiches. Tout le monde peut en envoyer, même sans compte.
-- Aucun droit de lecture n'est donné : seule l'équipe les lit, sur le site de Supabase.
create table public.content_reports (
  id bigint generated always as identity primary key,
  day_number smallint not null references public.daily_contents,
  message text not null check (message ~ '\S' and char_length(message) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.content_reports (day_number);

alter table public.content_reports enable row level security;

-- Derniers envois, pour en accepter 10 par heure. À part, car un signalement ne dit pas de qui il vient.
create table private.recent_reports (
  who bytea not null, -- empreinte du compte, ou de l'adresse IP pour un visiteur
  sent_at timestamptz not null default now()
);
create index on private.recent_reports (who);
alter table private.recent_reports enable row level security;

create function public.report_content(day_number int, message text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  headers constant jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  -- Comme dans private.check_invitation.
  caller constant bytea := private.hash(coalesce(
    auth.uid()::text, headers ->> 'cf-connecting-ip', split_part(headers ->> 'x-forwarded-for', ',', 1), ''
  ));
begin
  -- Un envoi à la fois par personne : sans cela, des envois simultanés passeraient la limite.
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  delete from private.recent_reports where sent_at <= now() - interval '1 hour';

  if (select count(*) from private.recent_reports where who = caller) >= 10 then
    perform private.fail('TOO_MANY_REPORTS', 'Trop de signalements. Réessayez dans une heure.');
  end if;
  if not exists (
    select from public.daily_contents as c
    where c.day_number = report_content.day_number and c.published_at <= now()
  ) then
    perform private.fail('CONTENT_NOT_FOUND', 'Cette fiche n''est pas publiée.');
  end if;

  insert into private.recent_reports (who) values (caller);
  insert into public.content_reports (day_number, message)
    values (report_content.day_number, report_content.message);
end;
$$;

grant execute on function public.report_content(int, text) to anon, authenticated;
