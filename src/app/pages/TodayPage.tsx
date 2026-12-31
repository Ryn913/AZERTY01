import { useState } from 'react'
import { Link } from 'react-router'
import { Page } from '../../components/Page'
import { loadCity } from '../../features/prayer-times/cityStorage'
import { TodayTimes } from '../../features/prayer-times/TodayTimes'

export function TodayPage() {
  const [city] = useState(loadCity)

  return (
    <Page title="Aujourd’hui">
      {city ? (
        <TodayTimes city={city} />
      ) : (
        <>
          <p>Les horaires dépendent de la ville. Aucune ville n’est encore choisie.</p>
          <Link
            to="/reglages"
            className="mt-6 inline-block rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
          >
            Choisir ma ville
          </Link>
        </>
      )}
    </Page>
  )
}
