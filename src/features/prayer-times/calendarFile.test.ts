import { expect, test } from 'vitest'
import { createCalendarFile } from './calendarFile'
import type { City } from './city'
import { getDayTimes } from './prayerTimes'
import { getRamadanDays, RAMADAN_START } from './ramadan'
import { DEFAULT_SETTINGS } from './settings'

const paris: City = {
  name: 'Paris',
  country: 'FR',
  latitude: 48.85,
  longitude: 2.35,
  timeZone: 'Europe/Paris',
}
const now = new Date('2027-02-01T12:00:00Z')

function createFile(city: City, start = RAMADAN_START) {
  const days = getRamadanDays(start).map((date) => ({
    date,
    times: getDayTimes(city, date, DEFAULT_SETTINGS),
  }))
  return createCalendarFile(city, days, now)
}

/** Relit le fichier : une ligne coupée est recollée, puis chaque événement devient un objet. */
function readEvents(file: string) {
  return file
    .replace(/\r\n /g, '')
    .split('BEGIN:VEVENT\r\n')
    .slice(1)
    .map((event) => {
      const [fields = '', alarm = ''] = event.split('BEGIN:VALARM\r\n')
      const read = (text: string, name: string) =>
        new RegExp(`^${name}:(.*)\r$`, 'm').exec(text)?.[1]
      return {
        id: read(fields, 'UID'),
        title: read(fields, 'SUMMARY'),
        start: read(fields, 'DTSTART'),
        end: read(fields, 'DTEND'),
        description: read(fields, 'DESCRIPTION'),
        alert: read(alarm, 'TRIGGER'),
      }
    })
}

test('contient la fin du suhoor et l’iftar des 30 jours', () => {
  const events = readEvents(createFile(paris))

  expect(events).toHaveLength(60)
  // À Paris le 8 février : 06:14 et 17:59, soit une heure de moins en temps universel.
  expect(events.slice(0, 2)).toEqual([
    {
      id: '2027-1-suhoor@ramadan-en-famille',
      title: 'Fin du suhoor',
      start: '20270208T051400Z',
      end: '20270208T052400Z',
      description: 'Paris. Date et horaire provisoires\\, à comparer avec ceux de sa mosquée.',
      alert: '-PT30M',
    },
    {
      id: '2027-1-iftar@ramadan-en-famille',
      title: 'Iftar (Maghrib)',
      start: '20270208T165900Z',
      end: '20270208T170900Z',
      description: 'Paris. Date et horaire provisoires\\, à comparer avec ceux de sa mosquée.',
      alert: 'PT0M',
    },
  ])
  expect(events.at(-1)?.start).toMatch(/^20270309T/)
})

test('garde les mêmes identifiants si le Ramadan commence un jour plus tard', () => {
  const ids = (start: string) => readEvents(createFile(paris, start)).map(({ id }) => id)

  expect(new Set(ids('2027-02-08')).size).toBe(60)
  expect(ids('2027-02-09')).toEqual(ids('2027-02-08'))
})

test('saute les jours sans horaires, dans le grand Nord', () => {
  const longyearbyen: City = {
    name: 'Longyearbyen',
    country: 'SJ',
    latitude: 78.22,
    longitude: 15.65,
    timeZone: 'Arctic/Longyearbyen',
  }
  const events = readEvents(createFile(longyearbyen))

  expect(events.length).toBeGreaterThan(0)
  expect(events.length).toBeLessThan(60)
  // Le premier jour manque, mais le dernier garde son numéro.
  expect(events[0]?.id).not.toMatch(/^2027-1-/)
  expect(events.at(-1)?.id).toBe('2027-30-iftar@ramadan-en-famille')
})

test('respecte le format : fins de ligne, 75 octets au plus, caractères spéciaux', () => {
  const name = 'Ville d’exemple; avec, des \\ signes et un très très très long nom accentué éééé'
  const file = createFile({ ...paris, name })
  const lines = file.split('\r\n')

  expect(lines[0]).toBe('BEGIN:VCALENDAR')
  expect(lines.slice(-2)).toEqual(['END:VCALENDAR', ''])
  expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  expect(Math.max(...lines.map((line) => new TextEncoder().encode(line).length))).toBeLessThanOrEqual(75)
  expect(readEvents(file)[0]?.description).toContain(
    'Ville d’exemple\\; avec\\, des \\\\ signes et un très très très long nom accentué éééé.',
  )
})
