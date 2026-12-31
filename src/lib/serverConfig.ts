import { z } from 'zod'

const configSchema = z.object({
  VITE_SUPABASE_URL: z.url({
    protocol: /^https?$/,
    error: 'VITE_SUPABASE_URL : adresse du projet Supabase attendue',
  }),
  // Tout ce qui commence par VITE_ est visible par les visiteurs : une clé secrète est refusée.
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_', {
    error: 'VITE_SUPABASE_PUBLISHABLE_KEY : clé publique attendue (sb_publishable_...), jamais la clé secrète',
  }),
})

/**
 * Lit l'adresse et la clé publique de la base. Rien si l'une des deux manque.
 * Arrête tout si une valeur est mauvaise, sans jamais l'écrire dans le message.
 */
export function readServerConfig(env: Record<string, unknown>) {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) return undefined

  const result = configSchema.safeParse(env)
  if (!result.success) {
    throw new Error(result.error.issues.map((issue) => issue.message).join('\n'))
  }
  return {
    url: result.data.VITE_SUPABASE_URL,
    publishableKey: result.data.VITE_SUPABASE_PUBLISHABLE_KEY,
  }
}
