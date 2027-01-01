// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'
import { invitationLink } from './pendingInvitation'

/** Refus prévus par la base. Les autres erreurs sont des pannes. */
const refusalSchema = z.enum([
  'INVITATION_INVALID',
  'TOO_MANY_ATTEMPTS',
  'FAMILY_FULL',
  'ALREADY_IN_FAMILY',
])
export type Refusal = z.infer<typeof refusalSchema>

const previewSchema = z.object({ family_name: z.string(), invited_by: z.string() })
const sentSchema = z.array(z.object({ id: z.string(), expires_at: z.coerce.date() }))

export type Preview = { familyName: string; invitedBy: string } | { refusal: Refusal }

/** Crée un lien valable 7 jours. La base ne le donne qu'une fois. */
export async function createInvitation(familyId: string) {
  const { data } = await withMaxWait((signal) =>
    getSupabase()
      .rpc('create_invitation', { family_id: familyId })
      .abortSignal(signal)
      .throwOnError(),
  )
  return invitationLink(z.string().parse(data))
}

/** Les liens encore valables, celui qui dure le plus longtemps en premier. */
export async function readInvitations() {
  const { data } = await withMaxWait((signal) =>
    getSupabase()
      .from('invitations')
      .select('id, expires_at')
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: false })
      .abortSignal(signal)
      .throwOnError(),
  )
  return sentSchema.parse(data).map((sent) => ({ id: sent.id, expiresAt: sent.expires_at }))
}

/** Annule des liens. Les personnes déjà dans le groupe y restent. */
export async function revokeInvitations(ids: string[]) {
  await withMaxWait((signal) =>
    Promise.all(
      ids.map((id) =>
        getSupabase()
          .rpc('revoke_invitation', { invitation_id: id })
          .abortSignal(signal)
          .throwOnError(),
      ),
    ),
  )
}

/** Dit qui invite et dans quel groupe, même sans compte. */
export async function previewInvitation(token: string): Promise<Preview> {
  const { data, error } = await withMaxWait((signal) =>
    getSupabase().rpc('preview_invitation', { token }).abortSignal(signal),
  )
  if (error) return { refusal: toRefusal(error) }
  const preview = previewSchema.parse(data)
  return { familyName: preview.family_name, invitedBy: preview.invited_by }
}

/** Rejoint le groupe, ou dit pourquoi ce n'est pas possible. */
export async function acceptInvitation(token: string): Promise<'JOINED' | Refusal> {
  const { error } = await withMaxWait((signal) =>
    getSupabase().rpc('accept_invitation', { token }).abortSignal(signal),
  )
  return error ? toRefusal(error) : 'JOINED'
}

function toRefusal(error: { code: string }) {
  const refusal = refusalSchema.safeParse(error.code)
  if (!refusal.success) throw error
  return refusal.data
}
