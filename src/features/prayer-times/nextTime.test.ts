import { describe, expect, test } from 'vitest'
import type { City } from './city'
import { formatCountdown, getNextTime } from './nextTime'
import { formatTime, localDate, type TimesSettings } from './prayerTimes'

const settings: TimesSettings = { method: 'angle18', suhoorMargin: 10, adjustments: {} }

const paris: City = {
  name: 'Paris',
  country: 'FR',
  latitude: 48.85,
  longitude: 2.35,
  timeZone: 'Europe/Paris',
}

function nextTime(city: City, now: string, changes: Partial<TimesSettings> = {}) {
  const next = getNextTime(city, new Date(now), { ...settings, ...changes })
  if (!next) return null
  const { timeZone } = city
  return `${next.name} ${localDate(next.time, timeZone)} ${formatTime(next.time, timeZone)}`
}

describe('prochain horaire', () => {
  // Paris, 8 février 2027 : 06:14, 06:24, 13:05, 15:34, 17:59, 19:47.
  test.each([
    ['2027-02-08T00:00:00+01:00', 'suhoor 2027-02-08 06:14'],
    ['2027-02-08T06:20:00+01:00', 'fajr 2027-02-08 06:24'],
    ['2027-02-08T06:24:01+01:00', 'dhuhr 2027-02-08 13:05'],
    ['2027-02-08T14:00:00+01:00', 'asr 2027-02-08 15:34'],
    ['2027-02-08T17:58:59+01:00', 'iftar 2027-02-08 17:59'],
    ['2027-02-08T18:30:00+01:00', 'isha 2027-02-08 19:47'],
  ])('%s : %s', (now, expected) => {
    expect(nextTime(paris, now)).toBe(expected)
  })

  test('à l’heure exacte, passe au suivant', () => {
    expect(nextTime(paris, '2027-02-08T17:59:00+01:00')).toBe('isha 2027-02-08 19:47')
  })

  test('après l’Isha, donne la fin du suhoor du lendemain', () => {
    expect(nextTime(paris, '2027-02-08T19:47:00+01:00')).toBe('suhoor 2027-02-09 06:12')
    expect(nextTime(paris, '2027-02-08T23:59:59+01:00')).toBe('suhoor 2027-02-09 06:12')
    expect(nextTime(paris, '2027-02-09T00:00:00+01:00')).toBe('suhoor 2027-02-09 06:12')
  })

  test('n’oublie pas l’Isha de la veille quand elle tombe après minuit', () => {
    const summer = { method: 'angle15' } as const
    const before = nextTime(paris, '2027-06-20T23:55:00+02:00', summer)
    expect(before).toMatch(/^isha 2027-06-21 00:/)
    expect(nextTime(paris, '2027-06-21T00:01:00+02:00', summer)).toBe(before)
  })

  test('suit le jour de la ville, pas celui de l’appareil', () => {
    const noumea: City = {
      name: 'Nouméa',
      country: 'NC',
      latitude: -22.27,
      longitude: 166.45,
      timeZone: 'Pacific/Noumea',
    }
    // À Paris, on est encore le 8 février.
    expect(nextTime(noumea, '2027-02-08T20:00:00+01:00')).toMatch(/^dhuhr 2027-02-09 1/)
  })

  test('ne donne rien quand le soleil ne se lève pas', () => {
    const longyearbyen: City = {
      name: 'Longyearbyen',
      country: 'SJ',
      latitude: 78.22,
      longitude: 15.65,
      timeZone: 'Arctic/Longyearbyen',
    }
    expect(nextTime(longyearbyen, '2027-01-10T12:00:00+01:00')).toBeNull()
  })
})

test.each([
  ['06:00:00', '08:05:09', '2 h 05 min 09 s'],
  ['06:00:00', '07:00:00', '1 h 00 min 00 s'],
  ['06:00:00', '06:59:59', '59 min 59 s'],
  ['06:00:00', '06:01:05', '1 min 05 s'],
  ['06:00:00', '06:00:09', '9 s'],
  ['06:00:00.400', '06:00:01', '1 s'],
  ['06:00:00', '05:59:00', '0 s'],
])('compte à rebours de %s à %s : %s', (from, to, expected) => {
  const at = (time: string) => new Date(`2027-02-08T${time}Z`)
  expect(formatCountdown(at(from), at(to))).toBe(expected)
})
