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

const countryNames = new Intl.DisplayNames('fr', { type: 'region' })

/** Ce qui suit le nom de la ville : « (93), France » ou « , Algérie ». */
export function cityDetails({ region, country }: City) {
  const countryName = countryNames.of(country) ?? country
  return region ? ` (${region}), ${countryName}` : `, ${countryName}`
}
