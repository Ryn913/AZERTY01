import { useSyncExternalStore } from 'react'

/** Proposition d'installation de Chrome. Absente de Safari, et encore inconnue de TypeScript. */
type InstallPromptEvent = Event & { prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }> }

let saved: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

function save(event: InstallPromptEvent | null) {
  saved = event
  for (const listener of listeners) listener()
}

/** À appeler au démarrage : Chrome envoie sa proposition une seule fois, sur n'importe quel écran. */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Chrome n'affiche pas sa propre bannière : le guide la remplace.
    event.preventDefault()
    save(event as InstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => save(null))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Donne la fonction qui ouvre l'installation de Chrome, ou `null` si elle n'est pas disponible. */
export function useInstallPrompt() {
  const event = useSyncExternalStore(subscribe, () => saved)
  if (!event) return null

  return async () => {
    // Chaque proposition ne sert qu'une fois.
    save(null)
    const { outcome } = await event.prompt()
    return outcome === 'accepted'
  }
}
