import { citySchema, type City } from './city'

const STORAGE_KEY = 'ramadan:city'

/** Donne la ville enregistrée sur l'appareil, ou `null` si elle est absente ou illisible. */
export function loadCity(): City | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? citySchema.parse(JSON.parse(saved)) : null
  } catch {
    return null
  }
}

/** Donne `false` si l'appareil refuse l'enregistrement (stockage bloqué ou plein). */
export function saveCity(city: City): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(city))
    return true
  } catch {
    return false
  }
}
