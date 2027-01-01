import { DailyContentCard } from '../features/daily-content/DailyContentCard'
import { getDayNumber, RAMADAN_DAYS } from '../features/prayer-times/ramadan'
import { CardMaker } from '../features/share-cards/CardMaker'
import { formatDay } from '../lib/formatDay'
import { ServerStatus } from './ServerStatus'
import { useRamadan } from './useRamadan'

/** Choisit la fiche du jour, selon la date de début réglée sur l'appareil. */
export function TodayContent() {
  const { today, start } = useRamadan()
  const day = getDayNumber(today, start)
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
