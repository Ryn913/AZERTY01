// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'
import type { Item, ShoppingChange } from './shoppingItems'

/** PostgreSQL : cette ligne existe déjà. */
const ALREADY_EXISTS = '23505'

const itemsSchema = z.array(
  z.object({
    id: z.string(),
    label: z.string(),
    checked_at: z.string().nullable(),
    created_at: z.string(),
  }),
)
const touchedSchema = z.array(z.object({ id: z.string() }))

export function readItems(familyId: string): Promise<Item[]> {
  return withMaxWait(async (signal) => {
    const { data } = await getSupabase()
      .from('shopping_items')
      .select('id, label, checked_at, created_at')
      .eq('family_id', familyId)
      .abortSignal(signal)
      .throwOnError()
    return itemsSchema.parse(data)
  })
}

/**
 * Change un seul article : ceux que les proches changent en même temps ne sont pas touchés.
 * Chaque changement peut être refait sans risque.
 */
export async function changeItem(familyId: string, change: ShoppingChange) {
  const { error, data } = await withMaxWait((signal) => {
    const table = getSupabase().from('shopping_items')
    switch (change.type) {
      case 'add':
        return table
          .insert({ id: change.id, family_id: familyId, label: change.label })
          .select('id')
          .abortSignal(signal)
      case 'check':
        // La base garde sa propre date.
        return table
          .update({ checked_at: change.isChecked ? new Date().toISOString() : null })
          .eq('id', change.id)
          .select('id')
          .abortSignal(signal)
      case 'remove':
        return table.delete().eq('id', change.id).select('id').abortSignal(signal)
    }
  })
  // Un essai précédent a réussi sans que la réponse arrive jusqu'ici.
  if (change.type === 'add' && error?.code === ALREADY_EXISTS) return
  if (error) throw error
  // Sans Premium, cocher ou retirer ne donne pas d'erreur : la base ne touche aucune ligne.
  if (touchedSchema.parse(data).length === 0) throw new Error('Aucun article changé')
}
