import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { City } from '../features/prayer-times/city'
import { loadCity } from '../features/prayer-times/cityStorage'
import { loadSettings, type Settings } from '../features/prayer-times/settings'

type CityGateProps = {
  children: (city: City, settings: Settings) => ReactNode
}

/** Affiche l'écran avec la ville et les réglages enregistrés, ou propose d'en choisir une. */
export function CityGate({ children }: CityGateProps) {
  const [city] = useState(loadCity)
  const [settings] = useState(loadSettings)
  if (city) return children(city, settings)

  return (
    <>
      <p>Les horaires dépendent de la ville. Aucune ville n’est encore choisie.</p>
      <Link
        to="/reglages"
        className="mt-6 inline-block rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
      >
        Choisir ma ville
      </Link>
    </>
  )
}
