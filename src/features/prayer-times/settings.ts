import { z } from 'zod'
import { loadStored, saveStored } from '../../lib/storage'
import { METHODS, PRAYERS, PROVISIONAL_SETTINGS, type TimesSettings } from './prayerTimes'

const STORAGE_KEY = 'ramadan:settings'

/** Plus grand réglage possible, en minutes. */
export const MAX_MINUTES = 30

export type Settings = TimesSettings & {
  /** Début du Ramadan : un jour avant la date annoncée (-1), ce jour-là (0) ou un jour après (1). */
  startShift: number
}

const settingsSchema = z.object({
  method: z.enum(Object.keys(METHODS) as (keyof typeof METHODS)[]),
  suhoorMargin: z.int().min(0).max(MAX_MINUTES),
  adjustments: z.partialRecord(z.enum(PRAYERS), z.int().min(-MAX_MINUTES).max(MAX_MINUTES)),
  startShift: z.int().min(-1).max(1),
})

export const DEFAULT_SETTINGS: Settings = { ...PROVISIONAL_SETTINGS, startShift: 0 }

/** Donne les réglages d'origine, complétés par les choix enregistrés sur l'appareil. */
export function loadSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...loadStored(STORAGE_KEY, settingsSchema.partial()) }
}

/**
 * Enregistre seulement ce qui diffère de l'origine. Si une nouvelle version change
 * la méthode d'origine, elle s'applique donc à ceux qui n'ont pas choisi la leur.
 */
export function saveSettings(settings: Settings) {
  const isChanged = (key: keyof Settings) =>
    JSON.stringify(settings[key]) !== JSON.stringify(DEFAULT_SETTINGS[key])
  const changes = Object.entries(settings).filter(([key]) => isChanged(key as keyof Settings))
  return saveStored(STORAGE_KEY, Object.fromEntries(changes))
}
