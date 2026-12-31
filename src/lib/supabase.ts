import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readServerConfig } from './serverConfig'

let client: SupabaseClient | undefined

/** Donne l'accès à la base, toujours le même. Les droits sont vérifiés par la base (RLS). */
export function getSupabase() {
  if (client) return client
  const config = readServerConfig(import.meta.env)
  if (!config) throw new Error('Base non configurée : voir .env.example')
  client = createClient(config.url, config.publishableKey, {
    // Google renvoie un code à usage unique, inutile sans la clé gardée sur cet appareil.
    auth: { flowType: 'pkce' },
  })
  return client
}
