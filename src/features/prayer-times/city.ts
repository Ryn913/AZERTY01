import { z } from 'zod'

export const citySchema = z.object({
  name: z.string().min(1),
  /** Département, canton ou État, quand il aide à reconnaître la ville. */
  region: z.string().optional(),
  country: z.string().length(2),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timeZone: z.string().min(1),
})

export type City = z.infer<typeof citySchema>

// Sujet sensible : pour ces codes de pays, seul le nom de la ville s'affiche.
const HIDDEN_COUNTRIES = new Set(['IL', 'EH'])

const countryNames = new Intl.DisplayNames('fr', { type: 'region' })

/** Ce qui suit le nom de la ville : « (93), France », « , Algérie » ou rien. */
export function cityDetails({ region, country }: City) {
  if (HIDDEN_COUNTRIES.has(country)) return ''
  const countryName = countryNames.of(country) ?? country
  return region ? ` (${region}), ${countryName}` : `, ${countryName}`
}
