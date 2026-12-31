import { useState } from 'react'
import { DailyContentCard } from '../features/daily-content/DailyContentCard'
import { loadCity } from '../features/prayer-times/cityStorage'
import { addDays } from '../features/prayer-times/prayerTimes'
import { formatDay, getDayNumber, RAMADAN_DAYS, RAMADAN_START } from '../features/prayer-times/ramadan'
import { loadSettings } from '../features/prayer-times/settings'
import { useToday } from '../features/prayer-times/useNow'
import { CardMaker } from '../features/share-cards/CardMaker'
import { ServerStatus } from './ServerStatus'

/** Choisit la fiche du jour, selon la date de début réglée sur l'appareil. */
export function TodayContent() {
  // Sans ville choisie, le jour est celui de l'appareil.
  const [timeZone] = useState(
    () => loadCity()?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  )
  const [start] = useState(() => addDays(RAMADAN_START, loadSettings().startShift))
  const day = getDayNumber(useToday(timeZone), start)
  const isRamadan = day >= 1 && day <= RAMADAN_DAYS

  return (
    <>
      <section className="mt-10 border-t border-moon pt-8">
        <h2 className="text-xl font-bold text-night">Contenu du jour</h2>
        {isRamadan ? (
          <>
            <p className="mt-1">Jour {day} du Ramadan</p>
            <DailyContentCard day={day}>
              {(content) => (
                <CardMaker
                  key={day}
                  texts={{
                    Verset: {
                      arabic: content.verse_text,
                      french: content.verse_translation,
                      source: content.verse_ref,
                    },
                    Hadith: {
                      french: content.hadith_text,
                      source: `Source : ${content.hadith_source}\nDegré : ${content.hadith_grade}`,
                    },
                  }}
                />
              )}
            </DailyContentCard>
          </>
        ) : (
          <p className="mt-1">
            {day < 1
              ? `Chaque jour à partir du ${formatDay(start)} : un verset, un hadith, une explication et une action.`
              : 'Les fiches de ce Ramadan sont terminées.'}
          </p>
        )}
      </section>
      {/* Pendant le Ramadan, la fiche prévient elle-même : un seul message en cas de panne. */}
      {!isRamadan && <ServerStatus />}
    </>
  )
}
