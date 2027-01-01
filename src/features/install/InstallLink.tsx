import { Link } from 'react-router'
import { getDevice, isInstalled } from './device'

/** Ouvre le guide. Disparaît quand l'application est installée. */
export function InstallLink({ onPhoneOnly = false }: { onPhoneOnly?: boolean }) {
  if (isInstalled() || (onPhoneOnly && getDevice().kind === 'computer')) return null

  return (
    <section className="mt-10 border-t border-moon pt-8">
      <h2 className="text-xl font-bold text-night">Écran d’accueil</h2>
      <p className="mt-1">L’application peut s’ouvrir avec une icône, comme les autres.</p>
      <Link
        to="/installer"
        className="mt-4 inline-block rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
      >
        Installer l’application
      </Link>
    </section>
  )
}
