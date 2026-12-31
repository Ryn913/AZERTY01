import { useEffect, useState } from 'react'
import citiesUrl from './cities.txt?url'
import { assertCities, parseCities, type SearchableCity } from './citySearch'

type CitiesState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; cities: SearchableCity[] }

async function fetchCities(signal: AbortSignal) {
  const response = await fetch(citiesUrl, { signal })
  if (!response.ok) throw new Error(`Liste des villes : erreur ${response.status}`)
  const cities = parseCities(await response.text())
  assertCities(cities)
  return cities
}

/** Charge toute la liste depuis notre site : la recherche se fait ensuite sur l'appareil. */
export function useCities() {
  const [state, setState] = useState<CitiesState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchCities(controller.signal).then(
      (cities) => {
        if (!controller.signal.aborted) setState({ status: 'ready', cities })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt((count) => count + 1)
  }

  return { state, retry }
}
