import { afterEach, describe, expect, test } from 'vitest'
import citiesText from './cities.txt?raw'
import type { City } from './city'
import { parseCities } from './citySearch'
import {
  formatTime,
  getDayTimes,
  PRAYERS,
  PROVISIONAL_SETTINGS,
  type DayTimes,
  type TimesSettings,
} from './prayerTimes'

const cities = parseCities(citiesText).map(({ city }) => city)

function findCity(name: string, country: string) {
  const city = cities.find((item) => item.name === name && item.country === country)
  if (!city) throw new Error(`Ville absente : ${name}`)
  return city
}

const settings: TimesSettings = { method: 'angle18', suhoorMargin: 10, adjustments: {} }

function dayTimes(city: City, date: string, changes: Partial<TimesSettings> = {}): DayTimes {
  const times = getDayTimes(city, date, { ...settings, ...changes })
  if (!times) throw new Error(`Pas d'horaires : ${city.name}, ${date}`)
  return times
}

const minutes = (time: string) => {
  const [hour = NaN, minute = NaN] = time.split(':').map(Number)
  return hour * 60 + minute
}
const minutesBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 60_000
const localDate = (time: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone }).format(time)

// Références calculées sans adhan. Fajr, Dhuhr, Maghrib et Isha : api.aladhan.com.
// Asr : heure où l'ombre d'un objet atteint son ombre de midi plus sa hauteur (formules NOAA).
const references: [string, string, string, TimesSettings['method'], string][] = [
  ['Paris', 'FR', '2027-02-08', 'angle12', '07:00 13:05 15:33 17:59 19:10'],
  ['Paris', 'FR', '2027-02-08', 'angle15', '06:42 13:05 15:33 17:59 19:28'],
  ['Paris', 'FR', '2027-02-08', 'angle18', '06:24 13:05 15:33 17:59 19:47'],
  ['Paris', 'FR', '2027-03-09', 'angle18', '05:32 13:01 16:08 18:46 20:31'],
  ['Marseille', 'FR', '2027-02-08', 'angle18', '06:10 12:53 15:35 17:59 19:36'],
  ['Marseille', 'FR', '2027-03-09', 'angle18', '05:27 12:49 16:02 18:37 20:12'],
  ['Bruxelles', 'BE', '2027-02-08', 'angle18', '06:16 12:57 15:19 17:46 19:38'],
  ['Bruxelles', 'BE', '2027-03-09', 'angle18', '05:21 12:53 15:57 18:37 20:27'],
  ['Casablanca', 'MA', '2027-02-08', 'angle18', '05:57 12:45 15:45 18:08 19:32'],
  ['Casablanca', 'MA', '2027-03-09', 'angle18', '05:27 12:41 16:02 18:33 19:56'],
  ['Saint-Denis', 'RE', '2027-02-08', 'angle18', '04:46 12:32 15:52 18:59 20:18'],
  ['Saint-Denis', 'RE', '2027-03-09', 'angle18', '05:04 12:29 15:53 18:39 19:53'],
  // Jour du passage à l'heure d'été en France et en Belgique.
  ['Paris', 'FR', '2027-03-28', 'angle18', '05:48 13:56 17:25 20:15 22:04'],
  ['Bruxelles', 'BE', '2027-03-28', 'angle18', '05:34 13:48 17:16 20:08 22:03'],
]

describe('horaires de référence', () => {
  test.each(references)('%s (%s), %s, %s : à 1 minute près', (name, country, date, method, expected) => {
    const city = findCity(name, country)
    const times = dayTimes(city, date, { method })
    const expectedTimes = expected.split(' ')
    PRAYERS.forEach((prayer, index) => {
      const gap = minutes(formatTime(times[prayer], city.timeZone)) - minutes(expectedTimes[index] ?? '')
      expect(Math.abs(gap), prayer).toBeLessThanOrEqual(1)
    })
  })
})

describe('suhoor, iftar et réglages', () => {
  const paris = findCity('Paris', 'FR')
  const base = dayTimes(paris, '2027-02-08')

  test('le suhoor finit avant le Fajr, selon la marge choisie', () => {
    expect(minutesBetween(base.suhoor, base.fajr)).toBe(10)
    const noMargin = dayTimes(paris, '2027-02-08', { suhoorMargin: 0 })
    expect(noMargin.suhoor).toEqual(noMargin.fajr)
  })

  test('l’iftar est à l’heure du Maghrib', () => {
    expect(base.iftar).toEqual(base.maghrib)
  })

  test('la méthode change seulement le Fajr, le suhoor et l’Isha', () => {
    const other = dayTimes(paris, '2027-02-08', { method: 'angle12' })
    expect(other.fajr > base.fajr).toBe(true)
    expect(other.suhoor > base.suhoor).toBe(true)
    expect(other.isha < base.isha).toBe(true)
    expect([other.dhuhr, other.asr, other.maghrib]).toEqual([base.dhuhr, base.asr, base.maghrib])
  })

  test('chaque prière se décale en minutes, le suhoor et l’iftar suivent', () => {
    const adjustments = { fajr: -4, dhuhr: 5, asr: 1, maghrib: 3, isha: -2 }
    const moved = dayTimes(paris, '2027-02-08', { adjustments })
    for (const prayer of PRAYERS) {
      expect(minutesBetween(base[prayer], moved[prayer]), prayer).toBe(adjustments[prayer])
    }
    expect(minutesBetween(moved.suhoor, moved.fajr)).toBe(10)
    expect(moved.iftar).toEqual(moved.maghrib)
    // Un décalage ne doit pas rester pour le calcul suivant.
    expect(dayTimes(paris, '2027-02-08')).toEqual(base)
  })

  test('le réglage provisoire donne des horaires', () => {
    expect(getDayTimes(paris, '2027-02-08', PROVISIONAL_SETTINGS)).toEqual(base)
  })
})

describe('changement d’heure et fuseaux', () => {
  test.each([
    ['Paris', 'FR', '2027-03-27', '2027-03-28'],
    ['Paris', 'FR', '2027-10-31', '2027-10-30'],
    ['New York', 'US', '2027-03-13', '2027-03-14'],
  ])('%s (%s) : une heure de plus entre le %s et le %s', (name, country, winter, summer) => {
    const city = findCity(name, country)
    const dhuhr = (date: string) => minutes(formatTime(dayTimes(city, date).dhuhr, city.timeZone))
    const gap = dhuhr(summer) - dhuhr(winter)
    expect(gap).toBeGreaterThanOrEqual(59)
    expect(gap).toBeLessThanOrEqual(61)
  })

  describe('fuseau de l’appareil', () => {
    const initial = process.env.TZ
    afterEach(() => {
      if (initial === undefined) delete process.env.TZ
      else process.env.TZ = initial
    })

    test('il ne change pas les horaires de la ville', () => {
      const paris = findCity('Paris', 'FR')
      const offsets = new Set<number>()
      const results = ['Pacific/Kiritimati', 'Europe/Paris', 'Pacific/Honolulu'].map((timeZone) => {
        process.env.TZ = timeZone
        offsets.add(new Date(2027, 1, 8).getTimezoneOffset())
        return dayTimes(paris, '2027-02-08')
      })
      expect(offsets.size).toBe(3) // le fuseau a vraiment changé pendant le test
      expect(results[1]).toEqual(results[0])
      expect(results[2]).toEqual(results[0])
    })
  })

  test('dans chaque fuseau de la liste, le Dhuhr tombe le bon jour, vers midi', () => {
    const oneCityPerZone = new Map(cities.map((city) => [city.timeZone, city]))
    expect(oneCityPerZone.size).toBeGreaterThan(300)
    for (const city of oneCityPerZone.values()) {
      const { dhuhr } = getDayTimes(city, '2027-02-20', settings) ?? {}
      if (!dhuhr) throw new Error(`Pas d'horaires : ${city.name}`)
      expect(localDate(dhuhr, city.timeZone), city.name).toBe('2027-02-20')
      const time = minutes(formatTime(dhuhr, city.timeZone))
      expect(time, city.name).toBeGreaterThan(minutes('10:45'))
      expect(time, city.name).toBeLessThan(minutes('15:30'))
    }
  })

  test.each([
    ['Apia', 'WS'],
    ['Nuku‘alofa', 'TO'],
    ['Mata-Utu', 'WF'],
  ])('%s (%s) : les horaires sont ceux du bon jour', (name, country) => {
    const city = findCity(name, country)
    const times = dayTimes(city, '2027-02-08')
    for (const time of Object.values(times)) {
      expect(localDate(time, city.timeZone)).toBe('2027-02-08')
    }
  })
})

test('ne donne pas d’horaires quand le soleil ne se lève pas', () => {
  expect(getDayTimes(findCity('Longyearbyen', 'SJ'), '2027-01-10', settings)).toBeNull()
})

test('les 30 jours restent dans le bon ordre', () => {
  for (const [name, country] of [['Lille', 'FR'], ['Alger', 'DZ'], ['Montréal', 'CA']] as const) {
    const city = findCity(name, country)
    for (let day = 0; day < 30; day++) {
      const date = new Date(Date.UTC(2027, 1, 8 + day)).toISOString().slice(0, 10)
      const times = dayTimes(city, date)
      const order = [times.suhoor, ...PRAYERS.map((prayer) => times[prayer])].map(Number)
      expect(order, `${name} ${date}`).toEqual([...order].sort((a, b) => a - b))
    }
  }
})
