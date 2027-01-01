import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PERSONAL_DATA } from '../../lib/queryClient'
import type { Premium } from './premium'
import { premiumKey, usePremium } from './usePremium'

const focus = (element: HTMLElement | null) => element?.focus()
const endFormat = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
})

type TrialSectionProps = { userId: string; familyId: string; isOwner: boolean }

/** L'essai gratuit du groupe : tout le monde en voit la fin, seul le propriétaire le commence. */
export function TrialSection({ userId, familyId, isOwner }: TrialSectionProps) {
  const queryClient = useQueryClient()
  const queryKey = premiumKey(userId, familyId)

  const { data: premium, isError } = usePremium(userId, familyId)
  const start = useMutation({
    mutationKey: queryKey,
    mutationFn: async () => (await import('./premium')).startTrial(familyId),
    networkMode: 'always',
    onSuccess: async (started) => {
      // Une lecture commencée avant dirait encore « pas d'essai ».
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<Premium>(queryKey, started)
    },
    // L'essai a peut-être commencé quand même, ou le groupe a changé de propriétaire.
    // Sans attendre la relecture : hors ligne, elle fait plusieurs essais, et le message tarderait.
    onError: () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] }),
  })

  // Un simple membre n'a rien à faire ici tant que l'essai n'a pas commencé.
  if (!isOwner && (!premium || premium.status === 'FREE')) return null
  return (
    <section className="mt-8">
      <h3 className="text-lg font-bold text-night">Essai gratuit</h3>
      {!premium && (
        <p className="mt-1">
          {isError ? 'Impossible de voir l’essai gratuit pour le moment.' : 'Chargement…'}
        </p>
      )}

      {premium?.status === 'TRIAL' && (
        <>
          {start.isSuccess && (
            <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
              L’essai a commencé.
            </p>
          )}
          <p className="mt-1">
            Il dure jusqu’au <strong className="text-night">{endFormat.format(premium.endsAt)}</strong>, pour tout
            le groupe. Rien ne sera prélevé ni effacé à la fin.
          </p>
        </>
      )}

      {premium?.status === 'TRIAL_ENDED' && (
        <p className="mt-1">
          Il a pris fin le {endFormat.format(premium.endsAt)}. Rien n’a été prélevé ni effacé. Le groupe et un
          objectif commun restent gratuits.
        </p>
      )}

      {premium?.status === 'FREE' &&
        (start.isSuccess ? (
          <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
            L’essai gratuit a déjà été utilisé avec un autre groupe.
          </p>
        ) : (
          <>
            <p className="mt-1">
              Pendant 7 jours, tout le groupe peut remplir le planning de l’iftar et la liste de courses, et
              avoir plusieurs objectifs communs.
            </p>
            <p className="mt-2">
              Sans carte bancaire. Rien n’est prélevé ni effacé à la fin. L’essai se fait une seule fois.
            </p>
            <div role="alert">
              {start.isError && !start.isPending && (
                <p className="mt-3 font-semibold text-night">
                  Le début de l’essai n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.
                </p>
              )}
            </div>
            <button
              type="button"
              aria-disabled={start.isPending}
              onClick={() => {
                // `start.isPending` change un peu trop tard pour arrêter un double clic rapide.
                if (queryClient.isMutating({ mutationKey: queryKey }) === 0) start.mutate()
              }}
              className="mt-4 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
            >
              {start.isPending ? 'Un instant…' : 'Commencer l’essai'}
            </button>
          </>
        ))}
    </section>
  )
}
