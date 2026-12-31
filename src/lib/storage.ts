import type { z } from 'zod'

/** Donne la valeur enregistrée sur l'appareil, ou `null` si elle est absente ou illisible. */
export function loadStored<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const saved = localStorage.getItem(key)
    return saved ? schema.parse(JSON.parse(saved)) : null
  } catch {
    return null
  }
}

/** Donne `false` si l'appareil refuse l'enregistrement (stockage bloqué ou plein). */
export function saveStored(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
