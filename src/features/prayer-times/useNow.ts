import { useEffect, useState } from 'react'

/** Donne l'heure de l'appareil, mise à jour chaque seconde et au réveil du téléphone. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const update = () => setNow(new Date())
    const timer = setInterval(update, 1000)
    // En veille, le minuteur s'arrête : on se recale dès que l'écran revient.
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return now
}
