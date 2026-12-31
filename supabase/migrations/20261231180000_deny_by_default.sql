-- Accès refusé par défaut. Sans cela, Supabase donne tous les droits aux visiteurs
-- (anon) et aux personnes connectées (authenticated) sur chaque nouvelle table.
-- Chaque migration ouvre ensuite seulement les droits nécessaires.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;

-- PostgreSQL laisse aussi tout le monde (public) lancer les nouvelles fonctions.
-- Cette règle-là se retire seulement pour tous les schémas à la fois.
alter default privileges for role postgres
  revoke execute on functions from public;
