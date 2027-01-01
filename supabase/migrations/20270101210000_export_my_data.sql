-- Toutes les données d'une personne, pour le fichier qu'elle télécharge. À compléter à chaque nouvelle table :
-- export_my_data.test.sql le rappelle.
-- Marche aussi sans accord actif : chacun peut toujours récupérer ses données.
-- Les noms sont en français, car c'est la personne qui lit ce fichier. « json » garde leur ordre, pas « jsonb ».
create function public.export_my_data() returns json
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
grant execute on function public.export_my_data() to authenticated;
