// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'

const familySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    owner_id: z.string(),
    family_members: z.array(
      z.object({ user_id: z.string(), profiles: z.object({ display_name: z.string() }) }),
    ),
  })
  .nullable()

export type Family = {
  id: string
  name: string
  /** Du plus ancien au plus récent. */
  members: { id: string; firstName: string; isOwner: boolean }[]
}

/** Lit le groupe de la personne connectée, ou `null`. La base ne montre jamais les autres groupes. */
export function readFamily(): Promise<Family | null> {
  return withMaxWait(async (signal) => {
    const { data } = await getSupabase()
      .from('families')
      // « !family_id » : deux liens existent entre ces tables, les membres et le propriétaire.
      .select('id, name, owner_id, family_members!family_id(user_id, profiles(display_name))')
      .order('joined_at', { referencedTable: 'family_members' })
      .abortSignal(signal)
      .maybeSingle()
      .throwOnError()
    const family = familySchema.parse(data)
    return (
      family && {
        id: family.id,
        name: family.name,
        members: family.family_members.map((member) => ({
          id: member.user_id,
          firstName: member.profiles.display_name,
          isOwner: member.user_id === family.owner_id,
        })),
      }
    )
  })
}

/** Crée le groupe, puis le lit. Si la personne en a déjà un, donne celui-là. */
export async function createFamily(name: string): Promise<Family> {
  const { error } = await withMaxWait((signal) =>
    getSupabase().rpc('create_family', { name }).abortSignal(signal),
  )
  // Déjà un groupe : un essai précédent a pu réussir sans que la réponse arrive jusqu'ici.
  if (error && error.code !== 'ALREADY_IN_FAMILY') throw error
  const family = await readFamily()
  if (!family) throw new Error('Groupe introuvable')
  return family
}
