import { addDays } from './prayerTimes'

/** À CONFIRMER : premier jour de jeûne annoncé pour 2027. */
export const RAMADAN_START = '2027-02-08'

/** Les 30 jours à partir de la date de début, au format « 2027-02-08 ». */
export function getRamadanDays(start: string) {
  return Array.from({ length: 30 }, (_, index) => addDays(start, index))
}
