import { useMutation } from '@tanstack/react-query'
import { useId, type FormEvent } from 'react'
import { withMaxWait } from '../../lib/queryClient'

/** Même limite que dans la base. */
const MAX_LENGTH = 1000

async function sendReport(day: number, message: string) {
  const { getSupabase } = await import('../../lib/supabase')
  await withMaxWait((signal) =>
    getSupabase()
      .rpc('report_content', { day_number: day, message })
      .abortSignal(signal)
      .throwOnError(),
  )
}

const focus = (element: HTMLElement | null) => element?.focus()

/** Permet de signaler une erreur dans la fiche d'un jour, même sans compte. */
export function ReportForm({ day }: { day: number }) {
  const id = useId()
  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: (message: string) => sendReport(day, message),
    // Hors ligne, échoue tout de suite au lieu d'attendre sans rien dire.
    networkMode: 'always',
  })

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isPending) return
    const field = event.currentTarget.elements.namedItem('message') as HTMLTextAreaElement
    const message = field.value.trim()
    if (message) {
      mutate(message)
    } else {
      // Des espaces seuls : le navigateur demande alors de remplir le champ.
      field.value = ''
      field.reportValidity()
    }
  }

  if (isSuccess) {
    return (
      // Le formulaire disparaît : le focus passe au message, qui est donc lu à voix haute.
      <p ref={focus} tabIndex={-1} className="mt-6 py-3 font-semibold text-night outline-none">
        Merci, le signalement est envoyé.
      </p>
    )
  }

  return (
    <details className="mt-6 text-night">
      <summary className="cursor-pointer py-3 font-semibold">Signaler une erreur</summary>
      <form onSubmit={send} className="mt-2">
        <label htmlFor={id} className="font-semibold">
          Quelle est l’erreur ?
        </label>
        <p id={`${id}-help`} className="mt-1 text-base text-slate">
          L’équipe lira ce message. Il est envoyé sans nom : ne rien écrire de personnel.
        </p>
        <textarea
          id={id}
          name="message"
          required
          maxLength={MAX_LENGTH}
          rows={4}
          aria-describedby={`${id}-help`}
          className="mt-3 block w-full rounded-lg border-2 border-slate bg-white px-3 py-3"
        />
        <div role="alert">
          {error && !isPending && (
            <p className="mt-3 font-semibold">
              {'code' in error && error.code === 'TOO_MANY_REPORTS'
                ? 'Trop de signalements envoyés. Réessayer dans une heure.'
                : 'Le signalement n’a pas été envoyé. Vérifier la connexion Internet, puis réessayer.'}
            </p>
          )}
        </div>
        <button
          type="submit"
          aria-disabled={isPending}
          className="mt-4 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
        >
          {isPending ? 'Envoi…' : 'Envoyer'}
        </button>
      </form>
    </details>
  )
}
