import { addDays } from './prayerTimes'

/** À CONFIRMER : premier jour de jeûne annoncé pour 2027. */
export const RAMADAN_START = '2027-02-08'

export const RAMADAN_DAYS = 30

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
  return Array.from({ length: RAMADAN_DAYS }, (_, index) => addDays(start, index))
}

/**
 * Numéro d'un jour de Ramadan : 1 pour le jour de début, 30 pour le dernier.
 * Donne 0 ou moins avant le début, 31 ou plus après la fin.
 */
export function getDayNumber(date: string, start: string) {
  return (Date.parse(date) - Date.parse(start)) / 86_400_000 + 1
}
