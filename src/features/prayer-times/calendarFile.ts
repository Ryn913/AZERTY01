import type { City } from './city'
import type { DayTimes } from './prayerTimes'

export type Day = { date: string; times: DayTimes | null }

/** Certains calendriers refusent un événement sans durée. */
const EVENT_MINUTES = 10

const EVENTS = [
  // L'alerte du suhoor arrive avant la fin, pour avoir le temps de manger.
  { name: 'suhoor', title: 'Fin du suhoor', alert: '-PT30M' },
  { name: 'iftar', title: 'Iftar (Maghrib)', alert: 'PT0M' },
] as const

/** Écrit une heure en temps universel : elle reste juste quel que soit le fuseau du téléphone. */
const toUtc = (time: Date) => time.toISOString().replace(/[-:]|\.\d+/g, '')

const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&')

/** Coupe une ligne à 75 octets, la limite du format. La suite commence par une espace. */
function foldLine(line: string) {
  let folded = ''
  let size = 0
  for (const character of line) {
    const bytes = new TextEncoder().encode(character).length
    if (size + bytes > 75) {
      folded += '\r\n '
      size = 1
    }
    folded += character
    size += bytes
  }
  return folded
}

/** Crée un fichier calendrier (format iCalendar) avec la fin du suhoor et l'iftar de chaque jour. */
export function createCalendarFile(city: City, days: Day[], now: Date) {
  const year = days[0]?.date.slice(0, 4)
  const events = days.flatMap(({ times }, index) =>
    times === null
      ? []
      : EVENTS.flatMap(({ name, title, alert }) => [
          'BEGIN:VEVENT',
          // Même identifiant pour le même jour de jeûne : un nouvel export remplace l'ancien.
          `UID:${year}-${index + 1}-${name}@ramadan-en-famille`,
          `DTSTAMP:${toUtc(now)}`,
          `DTSTART:${toUtc(times[name])}`,
          `DTEND:${toUtc(new Date(times[name].getTime() + EVENT_MINUTES * 60_000))}`,
          `SUMMARY:${title}`,
          `DESCRIPTION:${escapeText(`${city.name}. Date et horaire provisoires, à comparer avec ceux de sa mosquée.`)}`,
          // N'occupe pas la journée aux yeux des collègues.
          'TRANSP:TRANSPARENT',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${title}`,
          `TRIGGER:${alert}`,
          'END:VALARM',
          'END:VEVENT',
        ]),
  )
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ramadan en famille//FR',
    ...events,
    'END:VCALENDAR',
  ]
  return lines.map((line) => `${foldLine(line)}\r\n`).join('')
}
