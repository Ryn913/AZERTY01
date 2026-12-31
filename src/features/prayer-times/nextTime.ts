import type { City } from './city'
import { getDayTimes, localDate, type TimesSettings } from './prayerTimes'

/** Horaires affichés, dans l'ordre. L'iftar et le Maghrib sont à la même heure. */
export const SHOWN_TIMES = ['suhoor', 'fajr', 'dhuhr', 'asr', 'iftar', 'isha'] as const

export type ShownTime = (typeof SHOWN_TIMES)[number]

function addDays(date: string, days: number) {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** Donne le premier horaire après `now`, ou `null` s'il n'y en a pas (grand Nord). */
export function getNextTime(city: City, now: Date, settings: TimesSettings) {
  const today = localDate(now, city.timeZone)
  // La veille compte aussi : en été, l'Isha peut tomber après minuit.
  const upcoming = [-1, 0, 1]
    .map((shift) => getDayTimes(city, addDays(today, shift), settings))
    .flatMap((times) => (times ? SHOWN_TIMES.map((name) => ({ name, time: times[name] })) : []))
    .filter(({ time }) => time > now)
    .sort((a, b) => a.time.getTime() - b.time.getTime())
  return upcoming[0] ?? null
}

/** Temps restant, par exemple « 2 h 05 min 09 s ». */
export function formatCountdown(from: Date, to: Date) {
  const total = Math.max(0, Math.ceil((to.getTime() - from.getTime()) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const twoDigits = (value: number) => String(value).padStart(2, '0')

  if (hours > 0) return `${hours} h ${twoDigits(minutes)} min ${twoDigits(seconds)} s`
  if (minutes > 0) return `${minutes} min ${twoDigits(seconds)} s`
  return `${seconds} s`
}
