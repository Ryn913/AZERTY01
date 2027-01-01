import { useMutation } from '@tanstack/react-query'
import { isInAppBrowser } from '../lib/inAppBrowser'

type OpenInBrowserProps = {
  title: string
  reason: string
  /** « Safari », « Chrome », ou « Safari ou Chrome ». */
  browser: string
  path: string
}

/** Aide à continuer dans un autre navigateur, par exemple depuis Instagram ou TikTok. */
export function OpenInBrowser({ title, reason, browser, path }: OpenInBrowserProps) {
  const link = `${window.location.origin}${path}`
  const copy = useMutation({
    mutationFn: () => navigator.clipboard.writeText(link),
    networkMode: 'always',
  })

  return (
    <div className="mt-4 rounded-lg border border-moon bg-white p-5 text-night">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">
        {reason}{' '}
        {isInAppBrowser(navigator.userAgent)
          ? 'Appuyer sur le menu en haut de l’écran (⋯ ou ⋮), puis sur « Ouvrir dans le navigateur ».'
          : `Copier le lien, puis le coller dans ${browser}.`}
      </p>
      <button
        type="button"
        onClick={() => copy.mutate()}
        className="mt-2 py-[0.625em] font-semibold underline underline-offset-4"
      >
        Copier le lien
      </button>
      <div role="status">
        {copy.isSuccess && <p>Lien copié. Il reste à le coller dans {browser}.</p>}
        {copy.isError && <p className="wrap-anywhere">Adresse à recopier : {link}</p>}
      </div>
    </div>
  )
}
