import { useEffect, useId, useRef, useState } from 'react'
import { cityDetails, type City } from './city'
import { MIN_SEARCH_LENGTH, searchCities } from './citySearch'
import { loadCity, saveCity } from './cityStorage'
import { useCities } from './useCities'

const MAX_RESULTS = 8

function CityName({ city }: { city: City }) {
  return (
    <>
      <span className="font-semibold text-night">{city.name}</span>
      {cityDetails(city)}
    </>
  )
}

function resultsMessage(count: number) {
  if (count === 0) return 'Aucune ville trouvée. Vérifier le nom ou choisir une grande ville proche.'
  if (count === 1) return '1 ville trouvée.'
  if (count <= MAX_RESULTS) return `${count} villes trouvées.`
  return `Voici ${MAX_RESULTS} villes. Écrire plus de lettres pour préciser.`
}

export function CityPicker() {
  const [city, setCity] = useState(loadCity)
  const [query, setQuery] = useState('')
  const [saveResult, setSaveResult] = useState<'saved' | 'failed' | null>(null)
  const { state, retry } = useCities()
  const cityRef = useRef<HTMLParagraphElement>(null)
  const inputId = useId()

  // Le bouton choisi disparaît : le focus passe sur la ville pour ne pas se perdre.
  useEffect(() => {
    if (saveResult === 'saved') cityRef.current?.focus()
  }, [saveResult])

  const isSearching = query.trim().length >= MIN_SEARCH_LENGTH
  const results = isSearching && state.status === 'ready' ? searchCities(state.cities, query) : []

  const choose = (chosen: City) => {
    if (!saveCity(chosen)) {
      setSaveResult('failed')
      return
    }
    setCity(chosen)
    setQuery('')
    setSaveResult('saved')
  }

  let message = ''
  if (saveResult === 'saved') message = 'Ville enregistrée sur cet appareil.'
  else if (saveResult === 'failed')
    message =
      'La ville n’a pas pu être enregistrée. Vérifier que le navigateur autorise le stockage, puis réessayer.'
  else if (isSearching && state.status === 'loading') message = 'Chargement des villes…'
  else if (isSearching && state.status === 'ready') message = resultsMessage(results.length)

  return (
    <section>
      <h2 className="text-xl font-bold text-night">Ville</h2>
      <p ref={cityRef} tabIndex={-1} className="mt-1 outline-none">
        {city ? <CityName city={city} /> : 'Aucune ville choisie.'}
      </p>

      <label htmlFor={inputId} className="mt-5 block font-semibold text-night">
        {city ? 'Changer de ville' : 'Chercher une ville'}
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setSaveResult(null)
        }}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="mt-2 block w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night"
      />

      <p role="status" className="mt-3">
        {message}
      </p>

      {state.status === 'error' && (
        <div role="alert" className="mt-3">
          <p>La liste des villes n’a pas pu être chargée. Vérifier la connexion, puis réessayer.</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
          >
            Réessayer
          </button>
        </div>
      )}

      {results.length > 0 && (
        <ul className="mt-3 divide-y divide-moon rounded-lg border border-moon bg-white">
          {results.slice(0, MAX_RESULTS).map((result) => (
            <li key={`${result.name}|${result.region}|${result.country}|${result.latitude}`}>
              <button
                type="button"
                onClick={() => choose(result)}
                className="block w-full px-4 py-3 text-left -outline-offset-3"
              >
                <CityName city={result} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-5 text-base">
        La ville reste sur cet appareil. Elle n’est envoyée à aucun serveur.
      </p>
      <p className="mt-2 text-base">
        Villes :{' '}
        <a href="https://www.geonames.org/" className="underline">
          GeoNames
        </a>
        , liste réduite, licence{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" className="underline">
          CC BY 4.0
        </a>
        .
      </p>
    </section>
  )
}
