import { isInAppBrowser } from '../lib/inAppBrowser'
import { CopyLink } from './CopyLink'

type OpenInBrowserProps = {
  title: string
  reason: string
  /** « Safari », « Chrome », ou « Safari ou Chrome ». */
  browser: string
  path: string
}

/** Aide à continuer dans un autre navigateur, par exemple depuis Instagram ou TikTok. */
export function OpenInBrowser({ title, reason, browser, path }: OpenInBrowserProps) {
  return (
    <div className="mt-4 rounded-lg border border-moon bg-white p-5 text-night">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">
        {reason}{' '}
        {isInAppBrowser(navigator.userAgent)
          ? 'Appuyer sur le menu en haut de l’écran (⋯ ou ⋮), puis sur « Ouvrir dans le navigateur ».'
          : `Copier le lien, puis le coller dans ${browser}.`}
      </p>
      <CopyLink link={window.location.origin + path} next={`Il reste à le coller dans ${browser}.`} />
    </div>
  )
}
