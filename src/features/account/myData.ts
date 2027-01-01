// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'

const dataSchema = z.record(z.string(), z.unknown())

/** Sans cette marque au début, un iPhone affiche mal les accents d'un fichier texte. */
const UTF8_MARK = '\uFEFF'

/**
 * Le fichier de toutes les données de la personne connectée. Le contenu est du JSON, qu'une autre
 * application peut relire. Il porte le nom « .txt » pour s'ouvrir d'un appui sur un téléphone.
 */
export async function createDataFile() {
  const { data } = await withMaxWait((signal) =>
    getSupabase().rpc('export_my_data').abortSignal(signal).throwOnError(),
  )
  const content = JSON.stringify(dataSchema.parse(data), null, 2)
  return new File([UTF8_MARK, content], 'mes-donnees-ramadan-en-famille.txt', { type: 'text/plain' })
}
