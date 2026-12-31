import { useState } from 'react'
import { createCalendarFile, type Day } from './calendarFile'
import type { City } from './city'

/** Vrai seulement sur iPhone et iPad, quand l'application est ouverte depuis l'écran d'accueil. */
const isInstalledOnIphone = () => (navigator as { standalone?: boolean }).standalone === true

function download(file: File) {
  const link = document.createElement('a')
  // L'adresse n'est jamais libérée : Safari la relit quand la personne accepte le fichier.
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
}

export function CalendarButton({ city, days }: { city: City; days: Day[] }) {
  const [message, setMessage] = useState('')

  const addToCalendar = async () => {
    setMessage('')
    const file = new File([createCalendarFile(city, days, new Date())], 'ramadan.ics', {
      type: 'text/calendar',
    })
    if (!isInstalledOnIphone()) {
      download(file)
      setMessage('Fichier créé. L’ouvrir pour ajouter les horaires au calendrier.')
      return
    }
    // Un téléchargement y bloque l'écran, sans retour possible (bugs.webkit.org/show_bug.cgi?id=290847).
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      // Fermer le menu de partage n'est pas une erreur.
      if (error instanceof DOMException && error.name === 'AbortError') return
      setMessage('Le fichier n’a pas pu être partagé. Réessayer, ou ouvrir l’application dans Safari.')
    }
  }

  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={() => void addToCalendar()}
        className="rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
      >
        Ajouter au calendrier
      </button>
      <p className="mt-2 text-base">
        Fin du suhoor et iftar des 30 jours, avec une alerte. À refaire après un changement de ville
        ou de réglage.
      </p>
      <div aria-live="polite">
        {message && (
          <p className="mt-3 rounded-lg bg-night px-4 py-3 text-base text-white">{message}</p>
        )}
      </div>
    </div>
  )
}
