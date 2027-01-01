-- Les appareils qui reçoivent des notifications.

create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  -- L'adresse donnée par le navigateur. Le serveur y envoie des messages : sans cette liste, une personne
  -- pourrait lui faire contacter n'importe quel site, même interne.
  endpoint text not null unique check (
    char_length(endpoint) <= 1000 and endpoint ~ (
      '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com'
      '|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/\S+$'
    )
  ),
  -- De quoi chiffrer un message pour cet appareil seulement.
  public_key text not null check (public_key ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "Chacun voit ses appareils"
  on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "Chacun retire ses appareils"
  on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.push_subscriptions to authenticated;

-- Connaître l'adresse prouve qu'on a l'appareil : il passe donc à la personne connectée, même s'il servait à une autre.
create function public.save_push_subscription(endpoint text, public_key text, auth_key text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_consent();
  insert into public.push_subscriptions as s (user_id, endpoint, public_key, auth_key)
    values (
      auth.uid(), save_push_subscription.endpoint,
      save_push_subscription.public_key, save_push_subscription.auth_key
    )
    on conflict on constraint push_subscriptions_endpoint_key do update
      set user_id = excluded.user_id, public_key = excluded.public_key, auth_key = excluded.auth_key, created_at = now();
  -- 10 appareils par personne : les plus anciens ne servent sans doute plus.
  delete from public.push_subscriptions as s where s.user_id = auth.uid() and s.id not in (
    select recent.id from public.push_subscriptions as recent where recent.user_id = auth.uid()
      order by recent.created_at desc, recent.id desc limit 10
  );
end;
$$;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Sans accord, plus aucune notification.
create function private.forget_devices() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions as s where s.user_id = new.user_id;
  return null;
end;
$$;
create trigger forget_devices
  after update of withdrawn_at on public.consents
  for each row when (new.type = 'account' and new.withdrawn_at is not null)
  execute function private.forget_devices();

-- Le fichier « Mes données » contient aussi ces appareils. Le reste ne change pas.
create or replace function public.export_my_data() returns json
language sql stable security definer
set search_path = ''
as $$
  select json_build_object(
    'fichier créé le', now(),
    'compte', (
      select json_build_object(
        'e-mail', u.email,
        'créé le', u.created_at,
        'dernière connexion', u.last_sign_in_at,
        'transmis par Google', u.raw_user_meta_data
      ) from auth.users as u where u.id = auth.uid()
    ),
    'appareils connectés', (
      select coalesce(json_agg(json_build_object(
        'depuis le', s.created_at,
        'navigateur', s.user_agent,
        'adresse IP', host(s.ip)
      ) order by s.created_at), '[]') from auth.sessions as s where s.user_id = auth.uid()
    ),
    'appareils avec notifications', (
      select coalesce(json_agg(json_build_object(
        'depuis le', s.created_at,
        'adresse d''envoi', s.endpoint
      ) order by s.created_at), '[]') from public.push_subscriptions as s where s.user_id = auth.uid()
    ),
    'prénom', (select p.display_name from public.profiles as p where p.id = auth.uid()),
    'accords', (
      select coalesce(json_agg(json_build_object(
        'type', c.type,
        'version', c.version,
        'donné le', c.granted_at,
        'retiré le', c.withdrawn_at
      ) order by c.id), '[]') from public.consents as c where c.user_id = auth.uid()
    ),
    'essai gratuit commencé le', (select t.started_at from private.trials as t where t.user_id = auth.uid()),
    'groupe familial', (
      select json_build_object(
        'nom', f.name,
        'arrivée le', m.joined_at,
        'propriétaire', f.owner_id = m.user_id
      ) from public.family_members as m join public.families as f on f.id = m.family_id where m.user_id = auth.uid()
    ),
    'objectifs personnels', (
      select coalesce(json_agg(json_build_object(
        'nom', g.title,
        'quantité', g.target,
        'unité', g.type,
        'premier jour', g.start_date,
        'dernier jour', g.end_date,
        'créé le', g.created_at
      ) order by g.created_at), '[]') from public.goals as g where g.user_id = auth.uid()
    ),
    -- Les deux suivants : dans mes objectifs et dans ceux du groupe, mais seulement ce que j'ai fait.
    'lectures notées', (
      select coalesce(json_agg(json_build_object(
        'objectif', g.title,
        'jour', p.date,
        'quantité', p.amount,
        'unité', g.type
      ) order by g.created_at, p.date), '[]')
        from public.goal_progress as p join public.goals as g on g.id = p.goal_id where p.user_id = auth.uid()
    ),
    'parts prises', (
      select coalesce(json_agg(json_build_object(
        'objectif', g.title,
        'part', p.part_number,
        'lue le', p.completed_at
      ) order by g.created_at, p.part_number), '[]')
        from public.goal_parts as p join public.goals as g on g.id = p.goal_id where p.assigned_to = auth.uid()
    ),
    -- Sans les notes du repas : tout le groupe les écrit, et elles peuvent parler d'un proche.
    'repas à préparer', (
      select coalesce(json_agg(json_build_object(
        'jour', i.date,
        'menu', i.menu
      ) order by i.date), '[]') from public.iftar_meals as i where i.cook_id = auth.uid()
    )
  );
$$;
