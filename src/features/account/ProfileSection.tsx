import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RetryMessage } from '../../components/RetryMessage'
import { ConsentForm } from './ConsentForm'
import type { Profile } from './profile'

const focus = (element: HTMLElement | null) => element?.focus()

type ProfileSectionProps = {
  userId: string
  /** Appelé quand la personne a refusé et que son compte est effacé. */
  onErased: () => void
}

/** Le prénom et l'accord de la personne connectée. Sans accord, rien d'autre n'est enregistré. */
export function ProfileSection({ userId, onErased }: ProfileSectionProps) {
  const queryClient = useQueryClient()
  const queryKey = ['profile', userId]

  const { data: profile, errorUpdateCount, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await import('./profile')).readProfile(userId),
    // Hors ligne, le dit tout de suite au lieu d'attendre.
    networkMode: 'always',
    refetchOnReconnect: true,
  })
  const accept = useMutation({
    mutationFn: async (firstName: string) => (await import('./profile')).giveConsent(firstName),
    networkMode: 'always',
    onSuccess: (_data, firstName) => {
      withdraw.reset()
      queryClient.setQueryData<Profile>(queryKey, { firstName, hasConsent: true })
    },
  })
  const refuse = useMutation({
    mutationFn: async () => (await import('./profile')).refuseConsent(),
    networkMode: 'always',
    onSuccess: onErased,
  })
  const withdraw = useMutation({
    mutationFn: async () => (await import('./profile')).withdrawConsent(),
    networkMode: 'always',
    onSuccess: () => {
      accept.reset()
      queryClient.setQueryData<Profile>(queryKey, (old) => old && { ...old, hasConsent: false })
    },
  })

  if (!profile) {
    return errorUpdateCount > 0 ? (
      <div className="mt-4">
        <RetryMessage
          title="Impossible de lire le prénom et l’accord pour le moment."
          isRetrying={isFetching}
          onRetry={refetch}
        />
      </div>
    ) : (
      <p className="mt-4">Chargement…</p>
    )
  }

  if (!profile.hasConsent) {
    const isBusy = accept.isPending || refuse.isPending
    return (
      <>
        {withdraw.isSuccess && (
          <p ref={focus} tabIndex={-1} className="mt-4 font-semibold text-night outline-none">
            L’accord est retiré. L’application n’enregistre plus rien avec ce compte.
          </p>
        )}
        <ConsentForm
          firstName={profile.firstName}
          isSaving={accept.isPending}
          hasFailed={accept.isError}
          onAccept={(firstName) => {
            if (!isBusy) accept.mutate(firstName)
          }}
        >
          {/* Un compte déjà utilisé ne s'efface pas ici : il peut avoir un groupe familial. */}
          {profile.firstName === null && (
            <>
              <p className="mt-6">
                En cas de refus, le compte est effacé. Les horaires et le contenu du jour restent
                disponibles.
              </p>
              <button
                type="button"
                aria-disabled={isBusy}
                onClick={() => {
                  if (!isBusy) refuse.mutate()
                }}
                className="mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
              >
                {refuse.isPending ? 'Effacement…' : 'Refuser et effacer le compte'}
              </button>
              <div role="alert">
                {refuse.isError && !refuse.isPending && (
                  <p className="mt-3 font-semibold text-night">
                    Le compte n’a pas pu être effacé. Vérifier la connexion Internet, puis réessayer.
                  </p>
                )}
              </div>
            </>
          )}
        </ConsentForm>
      </>
    )
  }

  return (
    <>
      {accept.isSuccess && (
        <p ref={focus} tabIndex={-1} className="mt-4 font-semibold text-night outline-none">
          C’est enregistré.
        </p>
      )}
      <p className="mt-1">
        Prénom : <strong className="text-night">{profile.firstName}</strong>
      </p>
      <details className="mt-3">
        <summary className="cursor-pointer py-3 font-semibold text-night">Retirer l’accord</summary>
        <p>
          L’application n’enregistrera plus rien avec ce compte. Le prénom et la preuve de l’accord restent
          gardés tant que le compte existe. L’accord peut être redonné plus tard.
        </p>
        <button
          type="button"
          aria-disabled={withdraw.isPending}
          onClick={() => {
            if (!withdraw.isPending) withdraw.mutate()
          }}
          className="mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
        >
          {withdraw.isPending ? 'Retrait…' : 'Retirer l’accord'}
        </button>
        <div role="alert">
          {withdraw.isError && !withdraw.isPending && (
            <p className="mt-3 font-semibold text-night">
              L’accord n’a pas pu être retiré. Vérifier la connexion Internet, puis réessayer.
            </p>
          )}
        </div>
      </details>
    </>
  )
}
