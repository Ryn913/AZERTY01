import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { OpenInBrowser } from '../../components/OpenInBrowser'
import { getDevice, isInstalled, type Device } from './device'
import { AddressBar, Confirmation, GuideIcon, HomeScreen, MenuList } from './GuidePictures'
import { useInstallPrompt } from './installPrompt'

/** Mots à chercher sur le téléphone. Les espaces gardent les guillemets sur la même ligne. */
const Label = ({ children }: { children: string }) => (
  <strong>
    «&nbsp;{children}&nbsp;»
  </strong>
)

const LAST_STEP = (
  <>
    Ouvrir l’application avec sa nouvelle icône. Si la ville n’est plus là, la choisir à nouveau.
    <HomeScreen />
  </>
)

const ADD_BUTTON = (
  <>
    Appuyer sur <Label>Ajouter</Label>. Si <Label>Ouvrir comme app web</Label> apparaît, le laisser activé.
    <Confirmation button="Ajouter" />
  </>
)

// Mots des menus relevés le 1er janvier 2027 dans l'aide d'Apple et de Google. Voir docs/ARCHITECTURE.md.
const SAFARI_STEPS = [
  <>
    Appuyer sur le bouton Partager.
    <AddressBar button="share" />
    <span className="mt-3 block">
      S’il n’est pas visible, appuyer d’abord sur le menu, près de l’adresse : trois points{' '}
      <GuideIcon name="more" className="size-6" /> ou trois lignes{' '}
      <GuideIcon name="pageMenu" className="size-6" />. Puis sur <Label>Partager</Label>.
    </span>
  </>,
  <>
    Faire défiler la liste, puis appuyer sur <Label>Sur l’écran d’accueil</Label>.
    <MenuList label="Sur l’écran d’accueil" icon="addToHome" />
    <span className="mt-3 block">
      Si ce choix est absent, appuyer tout en bas sur <Label>Modifier les actions</Label> pour l’ajouter.
    </span>
  </>,
  ADD_BUTTON,
  LAST_STEP,
]

const CHROME_IPHONE_STEPS = [
  <>
    Appuyer sur le bouton Partager, à droite de l’adresse.
    <AddressBar button="share" />
  </>,
  <>
    Faire défiler la liste, puis appuyer sur <Label>Ajouter à l’écran d’accueil</Label> ou{' '}
    <Label>Sur l’écran d’accueil</Label>.
    <MenuList label="… l’écran d’accueil" icon="addToHome" />
  </>,
  ADD_BUTTON,
  LAST_STEP,
]

const ANDROID_STEPS = [
  <>
    Appuyer sur le menu de Chrome, à droite de l’adresse.
    <AddressBar button="dots" />
  </>,
  <>
    Appuyer sur <Label>Ajouter à l’écran d’accueil</Label>. Ce choix peut aussi s’appeler{' '}
    <Label>Installer et créer un raccourci</Label>.
    <MenuList label="Ajouter à l’écran d’accueil" />
  </>,
  <>
    Appuyer sur <Label>Installer</Label>, puis confirmer.
    <Confirmation button="Installer" />
  </>,
  LAST_STEP,
]

function Steps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="mt-4 space-y-8">
      {steps.map((step, index) => (
        // Avec un texte très agrandi, le numéro passe au-dessus.
        <li key={index} className="flex flex-wrap gap-x-4 gap-y-2">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-night font-bold text-white"
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1 basis-[min(100%,12rem)] text-night">{step}</div>
        </li>
      ))}
    </ol>
  )
}

/** Chrome sur Android : un bouton suffit quand il propose l'installation. Sinon, les étapes. */
function AndroidSteps() {
  const install = useInstallPrompt()
  const [isAccepted, setIsAccepted] = useState(false)

  return (
    <>
      <div role="status">
        {isAccepted && (
          <p className="mt-4 font-semibold text-night">
            Installation en cours. L’icône va apparaître sur l’écran d’accueil ou dans la liste des
            applications.
          </p>
        )}
      </div>
      {install && (
        <button
          type="button"
          onClick={() => void install().then(setIsAccepted)}
          className="mt-4 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
        >
          Installer maintenant
        </button>
      )}
      {!isAccepted && (
        <>
          {install && <p className="mt-6">Si le bouton ne marche pas, suivre ces étapes.</p>}
          <Steps steps={ANDROID_STEPS} />
        </>
      )}
    </>
  )
}

const CalendarLink = () => (
  <Link
    to="/mois"
    className="mt-4 inline-block rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
  >
    Ajouter les horaires au calendrier
  </Link>
)

const appleNames = ({ kind }: Device) =>
  kind === 'ipad' ? { name: 'iPad', system: 'iPadOS' } : { name: 'iPhone', system: 'iOS' }

function TooOld({ device }: { device: Device }) {
  const { name, system } = appleNames(device)
  return (
    <section className="mt-6 rounded-lg border-2 border-saffron bg-white p-5 text-night">
      <h2 className="text-xl font-bold">Cet {name} est trop ancien pour les rappels</h2>
      <p className="mt-2">
        Il a {system} {device.oldVersion}. Les rappels demandent {system} 16.4 ou plus.
      </p>
      <p className="mt-2">
        Pour chercher une mise à jour : <Label>Réglages</Label>, <Label>Général</Label>, puis{' '}
        <Label>Mise à jour logicielle</Label>.
      </p>
      <p className="mt-2">Sans mise à jour, le calendrier de l’appareil peut prévenir à leur place.</p>
      <CalendarLink />
    </section>
  )
}

function DeviceGuide({ device: { kind, browser } }: { device: Device }) {
  if (kind === 'computer') {
    return (
      <>
        <p className="mt-4">
          Sur le téléphone, ouvrir{' '}
          <strong className="wrap-anywhere text-night">{window.location.host}/installer</strong>, puis suivre
          les étapes.
        </p>
        <details className="mt-6">
          <summary className="cursor-pointer py-3 font-semibold text-night">Sur iPhone, avec Safari</summary>
          <Steps steps={SAFARI_STEPS} />
        </details>
        <details>
          <summary className="cursor-pointer py-3 font-semibold text-night">Sur Android, avec Chrome</summary>
          <Steps steps={ANDROID_STEPS} />
        </details>
      </>
    )
  }

  if (browser === 'other') {
    const name = kind === 'android' ? 'Chrome' : 'Safari'
    return (
      <OpenInBrowser
        title={`Pour installer l’application, ouvrir cette page dans ${name}.`}
        reason="L’installation ne marche pas bien ici."
        browser={name}
        path="/installer"
      />
    )
  }

  if (kind === 'android') return <AndroidSteps />
  return <Steps steps={browser === 'chrome' ? CHROME_IPHONE_STEPS : SAFARI_STEPS} />
}

/** Montre comment ajouter l'application à l'écran d'accueil, selon le téléphone. */
export function InstallGuide() {
  const device = getDevice()
  const isApple = device.kind === 'iphone' || device.kind === 'ipad'

  return (
    <>
      {isInstalled() ? (
        <p>L’application est déjà installée sur cet appareil.</p>
      ) : (
        <p>
          L’application s’ouvre alors avec une icône, comme les autres, même sans Internet. C’est gratuit, sans
          passer par un magasin d’applications.
          {isApple && !device.oldVersion && ` Sur ${appleNames(device).name}, c’est obligatoire pour recevoir les rappels.`}
        </p>
      )}
      {device.oldVersion && <TooOld device={device} />}
      {!isInstalled() && (
        <>
          {device.oldVersion && <p className="mt-6">L’icône peut quand même être ajoutée.</p>}
          <DeviceGuide device={device} />
        </>
      )}
      {!device.oldVersion && (
        <section className="mt-10 border-t border-moon pt-8">
          <h2 className="text-xl font-bold text-night">Autre solution : le calendrier</h2>
          <p className="mt-1">
            Le calendrier du téléphone peut prévenir avant la fin du suhoor et à l’heure de l’iftar, même sans
            installer l’application.
          </p>
          <CalendarLink />
        </section>
      )}
    </>
  )
}
