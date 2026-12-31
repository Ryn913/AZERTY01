import { CalculationParameters, Coordinates, PrayerTimes } from 'adhan'
import type { City } from './city'

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const

export type Prayer = (typeof PRAYERS)[number]

/** Position du soleil sous l'horizon, en degrés, au Fajr et à l'Isha. */
export const METHODS = {
  angle12: { fajr: 12, isha: 12 },
  angle15: { fajr: 15, isha: 15 },
  angle18: { fajr: 18, isha: 18 },
  // Angles publiés par Aladhan (api.aladhan.com/v1/methods).
  algeria: { fajr: 18, isha: 17 },
  morocco: { fajr: 19, isha: 17 },
  tunisia: { fajr: 18, isha: 18 },
}

export type TimesSettings = {
  method: keyof typeof METHODS
  /** Minutes entre la fin du suhoor et le Fajr. */
  suhoorMargin: number
  /** Décalage en minutes, positif ou négatif, pour suivre sa mosquée. */
  adjustments: Partial<Record<Prayer, number>>
}

/**
 * À VALIDER par le relecteur religieux avant l'ouverture au public :
 * angles, marge du suhoor et calcul de l'Asr (ombre simple).
 * En attendant, le réglage le plus prudent pour le jeûne : le Fajr le plus tôt.
 */
export const PROVISIONAL_SETTINGS: TimesSettings = {
  method: 'angle18',
  suhoorMargin: 10,
  adjustments: {},
}

/** Jour dans la ville, au format « 2027-02-08 ». */
export function localDate(time: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone }).format(time)
}

/** Ajoute des jours à une date au format « 2027-02-08 ». */
export function addDays(date: string, days: number) {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

export type DayTimes = Record<'suhoor' | Prayer | 'iftar', Date>

/**
 * Calcule les horaires d'une ville sur l'appareil, sans Internet.
 *
 * @param date jour dans la ville, au format « 2027-02-08 »
 * @returns `null` si le soleil ne se lève pas ou ne se couche pas ce jour-là
 */
export function getDayTimes(city: City, date: string, settings: TimesSettings): DayTimes | null {
  const { fajr, isha } = METHODS[settings.method]
  const parameters = new CalculationParameters(null, fajr, isha)
  Object.assign(parameters.adjustments, settings.adjustments)
  const coordinates = new Coordinates(city.latitude, city.longitude)

  // adhan lit seulement le jour, le mois et l'année : le fuseau de l'appareil ne compte pas.
  const [year = NaN, month = NaN, day = NaN] = date.split('-').map(Number)
  const compute = (shift: number) =>
    new PrayerTimes(coordinates, new Date(year, month - 1, day + shift, 12), parameters)

  // Samoa, Tonga et Wallis ont une longitude ouest mais la date de l'Asie :
  // sans correction, adhan y donne les horaires du lendemain.
  let times = compute(0)
  if (localDate(times.dhuhr, city.timeZone) > date) times = compute(-1)

  if (PRAYERS.some((prayer) => Number.isNaN(times[prayer].getTime()))) return null

  return {
    suhoor: new Date(times.fajr.getTime() - settings.suhoorMargin * 60_000),
    fajr: times.fajr,
    dhuhr: times.dhuhr,
    asr: times.asr,
    maghrib: times.maghrib,
    iftar: times.maghrib,
    isha: times.isha,
  }
}

/** Heure locale de la ville, par exemple « 06:42 ». */
export function formatTime(time: Date, timeZone: string) {
  return new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit', timeZone }).format(time)
}
