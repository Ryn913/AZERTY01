import { Fragment, useMemo } from 'react'
import type { City } from './city'
import { SHOWN_TIMES, type ShownTime } from './nextTime'
import { formatTime, getDayTimes, PROVISIONAL_SETTINGS } from './prayerTimes'
import { getRamadanDays, RAMADAN_START } from './ramadan'
import { useToday } from './useNow'

const HEADERS: Record<ShownTime, string> = {
  suhoor: 'Suhoor',
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  iftar: 'Iftar',
  isha: 'Isha',
}

/** Écrit une date « 2027-02-08 » en français. */
function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('fr', { ...options, timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  )
}

const dayMonth = { weekday: 'long', day: 'numeric', month: 'long' } as const

export function MonthTimes({ city }: { city: City }) {
  const today = useToday(city.timeZone)
  const days = useMemo(
    () =>
      getRamadanDays(RAMADAN_START).map((date) => ({
        date,
        times: getDayTimes(city, date, PROVISIONAL_SETTINGS),
      })),
    [city],
  )
  const first = days[0]?.date ?? RAMADAN_START
  const last = days.at(-1)?.date ?? RAMADAN_START

  return (
    <>
      <p>
        <span className="font-semibold text-night">{city.name}</span>, du{' '}
        {formatDate(first, dayMonth)} au {formatDate(last, { ...dayMonth, year: 'numeric' })}
      </p>
      <p className="mt-3 text-base">
        Suhoor : heure de fin. Iftar : heure du Maghrib. Dates et horaires provisoires, à comparer
        avec ceux de sa mosquée.
      </p>
      {days.some(({ date }) => date === today) && (
        <a
          href="#aujourdhui"
          className="mt-3 inline-block py-2 font-semibold text-night underline underline-offset-4"
        >
          Aller à aujourd’hui
        </a>
      )}

      {/* Sur téléphone, le tableau prend toute la largeur. Il défile de côté s'il ne tient pas : écran étroit ou texte agrandi. */}
      <div className="@container -mx-5 mt-4 sm:mx-0">
        <div className="@max-[22rem]:overflow-x-auto">
          <table className="w-full text-center text-sm text-night tabular-nums @min-[22rem]:text-[0.9375rem] @min-[25rem]:text-base @min-[34rem]:text-lg">
            <caption className="sr-only">Horaires des 30 jours du Ramadan</caption>
            <thead className="sticky top-0 bg-night text-[0.9em] text-white">
              <tr>
                <th scope="col" className="py-3 pr-1 pl-1.5 text-left font-semibold">
                  Jour
                </th>
                {SHOWN_TIMES.map((name) => (
                  <th key={name} scope="col" className="px-0.5 py-3 font-semibold last:pr-1.5">
                    {HEADERS[name]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map(({ date, times }, index) => (
                <Fragment key={date}>
                  {(index === 0 || date.endsWith('-01')) && (
                    <tr>
                      <th scope="colgroup" colSpan={7} className="px-1.5 pt-5 pb-2 text-left font-bold">
                        {formatDate(date, { month: 'long', year: 'numeric' })}
                      </th>
                    </tr>
                  )}
                  <tr
                    id={date === today ? 'aujourdhui' : undefined}
                    aria-current={date === today ? 'date' : undefined}
                    className="scroll-mt-32 border-t border-moon aria-[current=date]:bg-saffron aria-[current=date]:font-bold"
                  >
                    <th scope="row" className="py-3 pr-1 pl-1.5 text-left font-bold whitespace-nowrap">
                      {formatDate(date, { weekday: 'short', day: 'numeric' })}
                    </th>
                    {times ? (
                      SHOWN_TIMES.map((name) => (
                        <td key={name} className="px-0.5 py-3 last:pr-1.5">
                          {formatTime(times[name], city.timeZone)}
                        </td>
                      ))
                    ) : (
                      <td colSpan={6} className="px-0.5 py-3">
                        Pas d’horaires : le soleil ne se lève pas ou ne se couche pas.
                      </td>
                    )}
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
