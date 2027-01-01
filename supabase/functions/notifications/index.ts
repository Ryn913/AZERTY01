// Lancé par Supabase avec Deno. Le contenu est dans handler.ts, testé avec le reste du projet.
import { createHandler } from './handler.ts'

declare const Deno: {
  env: { get: (name: string) => string | undefined }
  serve: (handler: (request: Request) => Promise<Response>) => void
}

Deno.serve(
  createHandler({
    pushKeys: Deno.env.get('PUSH_KEYS'),
    databaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
  }),
)
