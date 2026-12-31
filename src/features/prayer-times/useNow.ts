import { useEffect, useState } from 'react'
import { localDate } from './prayerTimes'

/** Appelle `update` chaque seconde et au réveil du téléphone. Renvoie de quoi l'arrêter. */
function onTick(update: () => void) {
  const timer = setInterval(update, 1000)
  // En veille, le minuteur s'arrête : on se recale dès que l'écran revient.
  document.addEventListener('visibilitychange', update)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', update)
  }
}

/** Donne l'heure de l'appareil, à la seconde près. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => onTick(() => setNow(new Date())), [])
  return now
}

/** Donne le jour dans la ville (« 2027-02-08 »). L'écran n'est redessiné qu'à minuit. */
export function useToday(timeZone: string) {
  const [today, setToday] = useState(() => localDate(new Date(), timeZone))
  useEffect(() => onTick(() => setToday(localDate(new Date(), timeZone))), [timeZone])
  return today
}
