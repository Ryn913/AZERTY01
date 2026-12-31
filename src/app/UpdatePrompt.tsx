import { useRegisterSW } from 'virtual:pwa-register/react'

/** Vérifie s'il y a une nouvelle version à chaque retour dans l'application. */
function checkOnReturn(registration: ServiceWorkerRegistration | undefined) {
  if (!registration) return
  // Une application installée peut rester ouverte des jours sans être rechargée.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    registration.update().catch(() => {
      // Hors ligne : la vérification se refera au prochain retour.
    })
  })
}

/** Garde l'application hors ligne et propose les nouvelles versions, sans rien bloquer. */
export function UpdatePrompt() {
  const {
    needRefresh: [isUpdateReady, setIsUpdateReady],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, registration) => checkOnReturn(registration) })

  return (
    <div role="status">
      {isUpdateReady && (
        // Taille limitée par la largeur (vw) : avec un texte très agrandi, l'écran reste visible.
        <div className="border-t border-moon bg-white text-[min(1rem,5vw)] text-night">
          <div className="mx-auto max-w-xl px-5 py-[min(0.75rem,3vw)]">
            <p className="font-semibold">Nouvelle version disponible</p>
            <div className="mt-1 flex items-center gap-5">
              <button
                type="button"
                onClick={() => void updateServiceWorker()}
                className="rounded-lg bg-night px-[1.25em] py-[0.625em] font-semibold text-white outline-night"
              >
                Mettre à jour
              </button>
              <button
                type="button"
                onClick={() => setIsUpdateReady(false)}
                className="py-[0.625em] font-semibold underline underline-offset-4"
              >
                Plus tard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
