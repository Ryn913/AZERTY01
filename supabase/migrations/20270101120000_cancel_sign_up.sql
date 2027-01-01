-- Google donne l'e-mail avant que l'accord soit demandé. Si la personne refuse, son compte est effacé.
-- Après la création du profil, un compte se supprime autrement : il peut avoir un groupe ou un abonnement.
create function public.cancel_sign_up() returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select from public.profiles where id = auth.uid()) then
    perform private.fail('PROFILE_EXISTS', 'Ce compte est déjà utilisé.');
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
grant execute on function public.cancel_sign_up() to authenticated;
