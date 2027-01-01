// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'
import type { GoalFields } from './goals'
import type { PartChange, SharedGoal } from './parts'

/** PostgreSQL : cette ligne existe déjà. */
const ALREADY_EXISTS = '23505'

const sharedGoalsSchema = z.array(
  z.object({
    id: z.string(),
    type: z.string(),
    title: z.string(),
    target: z.number(),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
    is_active: z.boolean(),
    goal_parts: z.array(
      z.object({
        part_number: z.number(),
        assigned_to: z.string().nullable(),
        completed_at: z.string().nullable(),
      }),
    ),
  }),
)
const touchedSchema = z.array(z.unknown())

/** Lit les objectifs du groupe et les parts prises, du plus ancien au plus récent. */
export function readSharedGoals(familyId: string): Promise<SharedGoal[]> {
  return withMaxWait(async (signal) => {
    const { data } = await getSupabase()
      .from('goals')
      .select(
        'id, type, title, target, start_date, end_date, is_active, goal_parts(part_number, assigned_to, completed_at)',
      )
      .eq('family_id', familyId)
      .order('created_at')
      .abortSignal(signal)
      .throwOnError()
    return sharedGoalsSchema.parse(data)
  })
}

/** Crée un objectif du groupe. Avec le même identifiant, réessayer n'en crée pas un deuxième. */
export async function createSharedGoal(familyId: string, id: string, fields: GoalFields) {
  const { error } = await withMaxWait((signal) =>
    getSupabase()
      .from('goals')
      .insert({ id, family_id: familyId, ...fields })
      .abortSignal(signal),
  )
  if (error && error.code !== ALREADY_EXISTS) throw error
}

export async function updateSharedGoal(id: string, fields: GoalFields) {
  const { data } = await withMaxWait((signal) =>
    getSupabase().from('goals').update(fields).eq('id', id).select('id').abortSignal(signal).throwOnError(),
  )
  checkTouched(data)
}

/** Efface l'objectif et les parts de tout le groupe. */
export async function deleteSharedGoal(id: string) {
  const { data } = await withMaxWait((signal) =>
    getSupabase().from('goals').delete().eq('id', id).select('id').abortSignal(signal).throwOnError(),
  )
  checkTouched(data)
}

/** Choisit l'objectif qui reste modifiable sans Premium. Les autres se lisent seulement. */
export async function chooseActiveGoal(id: string) {
  await withMaxWait((signal) =>
    getSupabase().rpc('set_active_goal', { goal_id: id }).abortSignal(signal).throwOnError(),
  )
}

/** Prend, coche ou rend une seule part. La base refuse de donner une part à deux personnes. */
export async function changePart({ goalId, number, ...change }: PartChange) {
  const key = { goal_id: goalId, part_number: number }
  const { data } = await withMaxWait((signal) => {
    const table = getSupabase().from('goal_parts')
    switch (change.type) {
      case 'take':
        return table.insert(key).select('part_number').abortSignal(signal).throwOnError()
      case 'read':
        // La base garde sa propre date.
        return table
          .update({ completed_at: change.isRead ? new Date().toISOString() : null })
          .match(key)
          .select('part_number')
          .abortSignal(signal)
          .throwOnError()
      case 'giveBack':
        return table.delete().match(key).select('part_number').abortSignal(signal).throwOnError()
    }
  })
  checkTouched(data)
}

/** Un changement interdit ne donne pas toujours d'erreur : parfois, la base ne touche aucune ligne. */
function checkTouched(data: unknown) {
  if (touchedSchema.parse(data).length === 0) throw new Error('Aucune ligne changée')
}
