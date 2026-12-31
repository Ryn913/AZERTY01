import type { City } from './city'
import { formatCountdown, getNextTime, SHOWN_TIMES, type ShownTime } from './nextTime'
import { formatTime, getDayTimes, localDate, type TimesSettings } from './prayerTimes'
import { useNow } from './useNow'

const LABELS: Record<ShownTime, string> = {
  suhoor: 'Fin du suhoor',
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  iftar: 'Iftar (Maghrib)',
  isha: 'Isha',
}

export function TodayTimes({ city, settings }: { city: City; settings: TimesSettings }) {
  const now = useNow()
  const { timeZone } = city
  const today = localDate(now, timeZone)
  const times = getDayTimes(city, today, settings)
  const next = getNextTime(city, now, settings)
  const isNext = (name: ShownTime) =>
    name === next?.name && times?.[name].getTime() === next.time.getTime()
  const isTomorrow = next !== null && localDate(next.time, timeZone) > today

  return (
    <>
      <p>
        <span className="font-semibold text-night">{city.name}</span>,{' '}
        {new Intl.DateTimeFormat('fr', { dateStyle: 'full', timeZone }).format(now)}
      </p>

      {next && times ? (
        <>
          <section
            aria-label="Prochain horaire"
            className="mt-5 rounded-2xl bg-night px-5 py-6 text-white"
          >
            <p className="text-xl font-semibold">
              {LABELS[next.name]}
              {isTomorrow && ', demain'}
            </p>
            {/* Taille limitée : l'heure doit tenir sur un petit écran, même avec un texte agrandi. */}
            <p className="mt-1 text-[min(3.75rem,19vw)] leading-none font-bold tabular-nums">
              {formatTime(next.time, timeZone)}
            </p>
            <p role="timer" className="mt-3 text-2xl font-semibold text-saffron tabular-nums">
              dans {formatCountdown(now, next.time)}
            </p>
          </section>

          <ol className="mt-5 text-night">
            {SHOWN_TIMES.map((name) => (
              <li
                key={name}
                aria-current={isNext(name) ? 'time' : undefined}
                className="flex flex-wrap justify-between gap-x-4 rounded-lg px-4 py-3 aria-[current=time]:bg-saffron aria-[current=time]:font-bold"
              >
                <span>{LABELS[name]}</span>{' '}
                <span className="tabular-nums">{formatTime(times[name], timeZone)}</span>
              </li>
            ))}
          </ol>

          <p className="mt-5 text-base">
            Horaires provisoires, à comparer avec ceux de sa mosquée.
          </p>
        </>
      ) : (
        <p className="mt-5">
          Aujourd’hui, le soleil ne se lève pas ou ne se couche pas dans cette ville. Les horaires
          ne peuvent pas être calculés.
        </p>
      )}
    </>
  )
}
