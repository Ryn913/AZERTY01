// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'

/** PostgreSQL : cette ligne existe déjà. */
const ALREADY_EXISTS = '23505'

const goalsSchema = z.array(
  z.object({
    id: z.string(),
    /** L'unité : « juz » ou « pages ». */
    type: z.string(),
    title: z.string(),
    target: z.number(),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
    goal_progress: z.array(z.object({ date: z.iso.date(), amount: z.number() })),
  }),
)

export type Goal = z.infer<typeof goalsSchema>[number]
export type GoalFields = Omit<Goal, 'id' | 'goal_progress'>

/** Lit les objectifs personnels, du plus ancien au plus récent. */
export function readGoals(userId: string): Promise<Goal[]> {
  return withMaxWait(async (signal) => {
    const { data } = await getSupabase()
      .from('goals')
      .select('id, type, title, target, start_date, end_date, goal_progress(date, amount)')
      // Sans cela, la base donne aussi les objectifs du groupe familial.
      .eq('user_id', userId)
      .order('created_at')
      .abortSignal(signal)
      .throwOnError()
    return goalsSchema.parse(data)
  })
}

/** Crée un objectif. Avec le même identifiant, réessayer n'en crée pas un deuxième. */
export async function createGoal(userId: string, id: string, fields: GoalFields) {
  const { error } = await withMaxWait((signal) =>
    getSupabase()
      .from('goals')
      .insert({ id, user_id: userId, ...fields })
      .abortSignal(signal),
  )
  if (error && error.code !== ALREADY_EXISTS) throw error
}

export async function updateGoal(id: string, fields: GoalFields) {
  await withMaxWait((signal) =>
    getSupabase().from('goals').update(fields).eq('id', id).abortSignal(signal).throwOnError(),
  )
}

/** Efface l'objectif et son avancée. */
export async function deleteGoal(id: string) {
  await withMaxWait((signal) =>
    getSupabase().from('goals').delete().eq('id', id).abortSignal(signal).throwOnError(),
  )
}

/** Enregistre le total lu pendant un jour, à la place de l'ancien. 0 l'efface. */
export async function noteProgress(goalId: string, date: string, amount: number) {
  await withMaxWait((signal) => {
    const progress = getSupabase().from('goal_progress')
    const change =
      amount > 0
        ? progress.upsert({ goal_id: goalId, date, amount }, { onConflict: 'goal_id,user_id,date' })
        : progress.delete().match({ goal_id: goalId, date })
    return change.abortSignal(signal).throwOnError()
  })
}
