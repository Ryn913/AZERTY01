import { useId, type FormEvent, type ReactNode } from 'react'

/** Même limite que dans la base. */
const MAX_LENGTH = 50

type ConsentFormProps = {
  /** Le prénom déjà enregistré, si l'accord a été retiré ou si son texte a changé. */
  firstName: string | null
  isSaving: boolean
  hasFailed: boolean
  onAccept: (firstName: string) => void
  /** Le refus, à côté de l'accord. */
  children?: ReactNode
}

/**
 * Demande le prénom, l'âge et l'accord. Rien n'est coché d'avance.
 * Texte provisoire, à faire relire. Après un changement, modifier aussi la version dans `profile.ts`.
 */
export function ConsentForm({ firstName, isSaving, hasFailed, onAccept, children }: ConsentFormProps) {
  const id = useId()

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSaving) return
    const field = event.currentTarget.elements.namedItem('firstName') as HTMLInputElement
    const name = field.value.trim()
    if (name) {
      onAccept(name)
    } else {
      // Des espaces seuls : le navigateur demande alors de remplir le champ.
      field.value = ''
      field.reportValidity()
    }
  }

  return (
    <form onSubmit={send} className="mt-6 rounded-lg border border-moon bg-white px-[16px] py-5">
      <h3 className="text-lg font-bold text-night">Avant de commencer</h3>
      <p className="mt-2">Avec un accord, l’application enregistre&nbsp;:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>le prénom, montré seulement au groupe familial&nbsp;;</li>
        <li>l’adresse e-mail, le nom et la photo donnés par Google, pour la connexion&nbsp;;</li>
        <li>ce qui sera ajouté ensuite&nbsp;: groupe familial, objectifs et repas.</li>
      </ul>
      <p className="mt-3">
        Cela sert à partager le Ramadan en famille et à tout retrouver sur un autre appareil. Rien n’est
        vendu, rien ne sert à la publicité.
      </p>
      <p className="mt-3">
        Ces informations peuvent montrer une pratique religieuse. C’est pourquoi un accord est demandé. Il
        peut être retiré à tout moment dans les réglages.
      </p>

      <label htmlFor={`${id}-name`} className="mt-5 block font-semibold text-night">
        Prénom
      </label>
      <input
        id={`${id}-name`}
        name="firstName"
        type="text"
        required
        maxLength={MAX_LENGTH}
        defaultValue={firstName ?? ''}
        autoComplete="given-name"
        className="mt-2 block w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night"
      />

      <Checkbox>J’ai au moins 15 ans.</Checkbox>
      <Checkbox>
        J’accepte que ces informations soient enregistrées, même si elles peuvent montrer ma pratique
        religieuse.
      </Checkbox>

      <div role="alert">
        {hasFailed && (
          <p className="mt-4 font-semibold text-night">
            L’enregistrement n’a pas abouti. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
      </div>
      <button
        type="submit"
        aria-disabled={isSaving}
        className="mt-5 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
      >
        {isSaving ? 'Enregistrement…' : 'Accepter et continuer'}
      </button>
      {children}
    </form>
  )
}

/** Toujours vide au départ, et nécessaire pour continuer. */
function Checkbox({ children }: { children: ReactNode }) {
  return (
    <label className="mt-4 flex items-start gap-3 py-1 text-night">
      <input type="checkbox" required className="mt-[0.2em] size-[1.25em] shrink-0 accent-night" />
      <span>{children}</span>
    </label>
  )
}
