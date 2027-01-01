// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'

const endSchema = z.coerce.date()
const rowSchema = z.object({ trial_ends_at: endSchema.nullable() }).nullable()

export type Premium = { status: 'FREE' } | { status: 'TRIAL' | 'TRIAL_ENDED'; endsAt: Date }

/** L'état à afficher. La base fait le même calcul avant chaque action réservée au Premium. */
export function premiumState(trialEndsAt: Date | null, now: Date): Premium {
  if (!trialEndsAt) return { status: 'FREE' }
  return { status: trialEndsAt > now ? 'TRIAL' : 'TRIAL_ENDED', endsAt: trialEndsAt }
}

/** L'état du groupe de la personne connectée. */
export async function readPremium(): Promise<Premium> {
  const { data } = await withMaxWait((signal) =>
    getSupabase().from('families').select('trial_ends_at').abortSignal(signal).maybeSingle().throwOnError(),
  )
  return premiumState(rowSchema.parse(data)?.trial_ends_at ?? null, new Date())
}

/**
 * Commence l'essai, et donne le nouvel état. `FREE` veut dire que la personne
 * a déjà utilisé son essai avec un autre groupe.
 */
export async function startTrial(familyId: string): Promise<Premium> {
  const { data, error } = await withMaxWait((signal) =>
    getSupabase().rpc('start_trial', { family_id: familyId }).abortSignal(signal),
  )
  // L'essai de ce groupe a pu commencer sans que la réponse arrive jusqu'ici.
  if (error?.code === 'TRIAL_USED') return readPremium()
  if (error) throw error
  return premiumState(endSchema.parse(data), new Date())
}
