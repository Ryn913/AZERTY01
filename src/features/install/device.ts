import { isInAppBrowser } from '../../lib/inAppBrowser'

export type Device = {
  kind: 'iphone' | 'ipad' | 'android' | 'computer'
  /**
   * « other » : navigateur où l'installation manque ou marche mal. Il faut alors ouvrir Safari
   * ou Chrome.
   */
  browser: 'safari' | 'chrome' | 'other'
  /** Version d'iOS, seulement si elle est trop ancienne pour les rappels. */
  oldVersion?: string
}

/** Les rappels d'une application web demandent iOS 16.4. */
const isOld = (major: number, minor: number) => major < 16 || (major === 16 && minor < 4)

/** Un iPad se présente comme un Mac : seul son écran tactile le trahit. */
export function readDevice(userAgent: string, touchPoints: number): Device {
  const isIpad = /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)

  if (/iPhone|iPod/.test(userAgent) || isIpad) {
    // À partir d'iOS 26, ce nombre reste bloqué à 18 : il suffit pour reconnaître un ancien iPhone.
    const version = / OS (\d+)_(\d+)/.exec(userAgent) ?? /Version\/(\d+)\.(\d+)/.exec(userAgent)
    const [major, minor] = (version ?? []).slice(1).map(Number)
    const isTooOld = major !== undefined && minor !== undefined && isOld(major, minor)
    return {
      kind: isIpad ? 'ipad' : 'iphone',
      // Avant iOS 16.4, Chrome ne peut rien ajouter à l'écran d'accueil.
      browser:
        /CriOS/.test(userAgent) && !isTooOld
          ? 'chrome'
          : isInAppBrowser(userAgent) || /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//.test(userAgent)
            ? 'other'
            : 'safari',
      ...(isTooOld && { oldVersion: `${major}.${minor}` }),
    }
  }

  if (/Android/.test(userAgent)) {
    // Navigateur de Samsung : l'installation y échoue souvent, d'après plusieurs rapports de 2026.
    const isChrome =
      /Chrome\//.test(userAgent) &&
      !isInAppBrowser(userAgent) &&
      !/SamsungBrowser|EdgA|GSA\/|OPR\/|DuckDuckGo|YaBrowser|MiuiBrowser|HuaweiBrowser/.test(userAgent)
    return { kind: 'android', browser: isChrome ? 'chrome' : 'other' }
  }

  return { kind: 'computer', browser: 'other' }
}

export const getDevice = () => readDevice(navigator.userAgent, navigator.maxTouchPoints)

/** Vrai quand l'application est ouverte avec son icône, et non dans un navigateur. */
export const isInstalled = () =>
  (navigator as { standalone?: boolean }).standalone === true ||
  window.matchMedia?.('(display-mode: standalone)').matches === true
