import { addDays } from './prayerTimes'

/** À CONFIRMER : premier jour de jeûne annoncé pour 2027. */
export const RAMADAN_START = '2027-02-08'

/** Écrit une date « 2027-02-08 » en français, par exemple « lundi 8 février ». */
export function formatDay(
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' },
) {
  return new Intl.DateTimeFormat('fr', { ...options, timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  )
}

/** Les 30 jours à partir de la date de début, au format « 2027-02-08 ». */
export function getRamadanDays(start: string) {
  return Array.from({ length: 30 }, (_, index) => addDays(start, index))
}
