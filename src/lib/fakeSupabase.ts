// Pour les tests seulement, à la place de `supabase.ts`. C'est le vrai client Supabase avec de
// fausses réponses : les demandes envoyées sont donc les vraies.
import { createClient } from '@supabase/supabase-js'
import { vi } from 'vitest'

/** Ce que la base répond à une demande, par exemple « GET /rest/v1/families?select=name ». */
export const answer = vi.fn<(request: string, body: unknown) => unknown>()

const client = createClient('https://base-fictive.invalid', 'exemple', {
  global: {
    fetch: async (input, init) => {
      const { pathname, search } = new URL(input as string)
      const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      const result = await answer(`${init?.method} ${pathname}${decodeURIComponent(search)}`, body)
      return result instanceof Response ? result : Response.json(result ?? null)
    },
  },
})
export const getSupabase = () => client

/** Une erreur de la base, prévue ou non. */
export const failure = (code = 'XX000', status = 500) =>
  Response.json({ code, message: 'Exemple de panne', details: null, hint: null }, { status })
