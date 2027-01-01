// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'
import { signOut } from './session'

/**
 * L'accord demandé par `ConsentForm.tsx`, avec la déclaration d'âge.
 * Changer la version à chaque changement de ce texte : l'accord est alors demandé à nouveau.
 */
const CONSENT = { type: 'account', version: '2027-01-01' }

/** PostgreSQL : cette ligne existe déjà. */
const ALREADY_EXISTS = '23505'

const profileSchema = z.object({ display_name: z.string() }).nullable()
const consentSchema = z.object({ id: z.number() }).nullable()

export type Profile = {
  /** `null` si la personne n'a encore jamais donné son accord. */
  firstName: string | null
  /** L'accord est actif et le prénom est enregistré. */
  hasConsent: boolean
}

/** Lit le prénom et l'accord de la personne connectée. */
export function readProfile(userId: string): Promise<Profile> {
  return withMaxWait(async (signal) => {
    const [profile, consent] = await Promise.all([
      getSupabase()
        .from('profiles')
        .select('display_name')
        // Sans cela, la base donne aussi les prénoms du groupe familial.
        .eq('id', userId)
        .abortSignal(signal)
        .maybeSingle()
        .throwOnError(),
      getSupabase()
        .from('consents')
        .select('id')
        .match(CONSENT)
        .is('withdrawn_at', null)
        .abortSignal(signal)
        .maybeSingle()
        .throwOnError(),
    ])
    const firstName = profileSchema.parse(profile.data)?.display_name ?? null
    return {
      firstName,
      // Un accord sans prénom : l'enregistrement a été coupé entre les deux. Il est alors à refaire.
      hasConsent: firstName !== null && consentSchema.parse(consent.data) !== null,
    }
  })
}

/** Enregistre l'accord, puis le prénom : jamais de prénom sans accord. */
export function giveConsent(firstName: string) {
  return withMaxWait(async (signal) => {
    const { error } = await getSupabase().from('consents').insert(CONSENT).abortSignal(signal)
    // Accord déjà enregistré : l'essai précédent a été coupé avant le prénom.
    if (error && error.code !== ALREADY_EXISTS) throw error
    await getSupabase()
      .from('profiles')
      .upsert({ display_name: firstName }, { onConflict: 'id' })
      .abortSignal(signal)
      .throwOnError()
  })
}

/** Retire l'accord, toutes versions comprises. La base garde la preuve et met elle-même la date. */
export async function withdrawConsent() {
  await withMaxWait((signal) =>
    getSupabase()
      .from('consents')
      .update({ withdrawn_at: new Date().toISOString() })
      .eq('type', CONSENT.type)
      .is('withdrawn_at', null)
      .abortSignal(signal)
      .throwOnError(),
  )
}

/** Efface le compte d'une personne qui refuse, puis déconnecte cet appareil. */
export async function refuseConsent() {
  await withMaxWait((signal) =>
    getSupabase().rpc('cancel_sign_up').abortSignal(signal).throwOnError(),
  )
  await signOut()
}

/** Supprime le compte et toutes ses traces, puis déconnecte cet appareil. */
export async function deleteAccount() {
  await withMaxWait((signal) =>
    getSupabase().rpc('delete_my_account').abortSignal(signal).throwOnError(),
  )
  await signOut()
}
