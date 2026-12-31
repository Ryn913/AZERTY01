import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { City } from '../features/prayer-times/city'
import { loadCity } from '../features/prayer-times/cityStorage'

/** Affiche l'écran de la ville enregistrée, ou propose d'en choisir une. */
export function CityGate({ children }: { children: (city: City) => ReactNode }) {
  const [city] = useState(loadCity)
  if (city) return children(city)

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
