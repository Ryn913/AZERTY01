// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'

const mealsSchema = z.array(
  z.object({ date: z.iso.date(), cook_id: z.string().nullable(), menu: z.string().nullable() }),
)

export type Meal = z.infer<typeof mealsSchema>[number]
export type MealFields = Omit<Meal, 'date'>

/** Lit les repas prévus entre deux jours compris. */
export function readMeals(familyId: string, first: string, last: string): Promise<Meal[]> {
  return withMaxWait(async (signal) => {
    const { data } = await getSupabase()
      .from('iftar_meals')
      .select('date, cook_id, menu')
      .eq('family_id', familyId)
      .gte('date', first)
      .lte('date', last)
      .abortSignal(signal)
      .throwOnError()
    return mealsSchema.parse(data)
  })
}

/**
 * Enregistre seulement ce qui a changé depuis l'ouverture du formulaire : si un proche choisit
 * le menu pendant qu'un autre choisit qui cuisine, les deux choix restent.
 */
export async function saveMeal(familyId: string, date: string, before: MealFields, after: MealFields) {
  const changes: Partial<MealFields> = {}
  if (after.cook_id !== before.cook_id) changes.cook_id = after.cook_id
  if (after.menu !== before.menu) changes.menu = after.menu
  if (Object.keys(changes).length === 0) return

  await withMaxWait((signal) =>
    getSupabase()
      .from('iftar_meals')
      .upsert({ family_id: familyId, date, ...changes }, { onConflict: 'family_id,date' })
      .abortSignal(signal)
      .throwOnError(),
  )
}
