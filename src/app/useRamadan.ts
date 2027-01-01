import { useState } from 'react'
import { loadCity } from '../features/prayer-times/cityStorage'
import { addDays } from '../features/prayer-times/prayerTimes'
import { RAMADAN_DAYS, RAMADAN_START } from '../features/prayer-times/ramadan'
import { loadSettings } from '../features/prayer-times/settings'
import { useToday } from '../features/prayer-times/useNow'

/** Le jour dans la ville, et les dates du Ramadan selon le premier jour réglé sur l'appareil. */
export function useRamadan() {
  // Sans ville choisie, le jour est celui de l'appareil.
  const [timeZone] = useState(
    () => loadCity()?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  )
  const [start] = useState(() => addDays(RAMADAN_START, loadSettings().startShift))
  return { today: useToday(timeZone), start, end: addDays(start, RAMADAN_DAYS - 1) }
}
