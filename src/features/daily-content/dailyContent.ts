import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { loadStored, saveStored } from '../../lib/storage'

const text = z.string().regex(/\S/)

/** Une fiche incomplète est refusée : jamais de hadith sans sa source et son degré. */
const dailyContentSchema = z.object({
  verse_ref: text,
  verse_text: text, // en arabe
  verse_translation: text,
  hadith_text: text,
  hadith_source: text,
  hadith_grade: text,
  explanation: text,
  action: text,
})

export type DailyContent = z.infer<typeof dailyContentSchema>

const storageKey = (day: number) => `ramadan:content:${day}`

/** Donne la fiche déjà lue sur cet appareil, ou `null`. */
export const loadContent = (day: number) => loadStored(storageKey(day), dailyContentSchema)

/**
 * Lit la fiche d'un jour (1 à 30) dans la base et en garde une copie pour le mode hors ligne.
 * Donne `null` si elle n'est pas publiée : la copie est alors effacée, car la fiche a pu être retirée.
 */
export async function readContent(day: number): Promise<DailyContent | null> {
  // Chargé à part : les horaires s'affichent sans attendre ce fichier.
  const { getSupabase } = await import('../../lib/supabase')
  const { data } = await withMaxWait((signal) =>
    getSupabase()
      .from('daily_contents')
      .select('*')
      .eq('day_number', day)
      .abortSignal(signal)
      .maybeSingle()
      .throwOnError(),
  )
  const content = dailyContentSchema.nullable().parse(data)
  saveStored(storageKey(day), content)
  return content
}
