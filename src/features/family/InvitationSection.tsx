import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { RetryMessage } from '../../components/RetryMessage'
import { PERSONAL_DATA } from '../../lib/queryClient'
import type { Preview, Refusal } from './invitation'
import { forgetInvitation } from './pendingInvitation'

const focus = (element: HTMLElement | null) => element?.focus()

const REFUSALS: Record<Refusal, string> = {
  INVITATION_INVALID:
    'Cette invitation n’est pas valable ou a expiré. Demander un nouveau lien à la personne qui invite.',
  TOO_MANY_ATTEMPTS: 'Trop d’essais avec des liens non valables. Réessayer dans une heure.',
  FAMILY_FULL: 'Ce groupe est complet : il a déjà 6 membres. Prévenir la personne qui invite.',
  ALREADY_IN_FAMILY: 'Ce compte a déjà un groupe, et chaque personne a un seul groupe.',
}

type InvitationSectionProps = {
  /** `null` si l'adresse ne contient pas d'invitation. */
  token: string | null
  /** La personne prête à rejoindre, `null` s'il manque son compte ou son accord, `undefined` si on ne sait pas encore. */
  guest: { id: string; firstName: string } | null | undefined
  /** De quoi se connecter et donner son accord. */
  children: ReactNode
}

/** Montre qui invite, puis permet de rejoindre le groupe. */
export function InvitationSection({ token, guest, children }: InvitationSectionProps) {
  const queryClient = useQueryClient()
  const mutationKey = ['invitation', token]

  const { data: preview, isError, isFetching, refetch } = useQuery({
    queryKey: ['invitation', token],
    queryFn: async (): Promise<Preview> => {
      if (!token) return { refusal: 'INVITATION_INVALID' }
      const answer = await (await import('./invitation')).previewInvitation(token)
      if ('refusal' in answer) forgetInvitation()
      return answer
    },
    // Ne redemande jamais tout seul un lien refusé : la base bloque après 10 refus.
    staleTime: Infinity,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
  const accept = useMutation({
    mutationKey,
    mutationFn: async () => (await import('./invitation')).acceptInvitation(token!),
    networkMode: 'always',
    onSuccess: forgetInvitation,
    onSettled: () => {
      // Relit le groupe, et l'accord : il a pu être retiré sur un autre appareil.
      void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, guest?.id] })
    },
  })

  // Le compte vient d'être demandé : le focus montre ensuite qu'il reste une étape.
  const [wasAsked, setWasAsked] = useState(false)
  if (guest === null && !wasAsked) setWasAsked(true)

  if (isError) {
    return (
      <RetryMessage
        title="Impossible de lire l’invitation pour le moment."
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  const refusal =
    accept.data && accept.data !== 'JOINED'
      ? accept.data
      : preview && 'refusal' in preview && preview.refusal
  if (refusal) {
    return (
      <>
        <p ref={accept.data && focus} tabIndex={-1} className="text-night outline-none">
          {REFUSALS[refusal]}
        </p>
        {refusal === 'ALREADY_IN_FAMILY' ? (
          <NextLink to="/famille">Voir le groupe</NextLink>
        ) : (
          <NextLink to="/">Voir les horaires du jour</NextLink>
        )}
      </>
    )
  }

  const invitation = preview && 'familyName' in preview && preview
  if (invitation && accept.data) {
    return (
      <div className="wrap-anywhere">
        <p ref={focus} tabIndex={-1} className="text-night outline-none">
          Bienvenue dans le groupe <strong>{invitation.familyName}</strong>.
        </p>
        <NextLink to="/famille">Voir le groupe</NextLink>
      </div>
    )
  }

  return (
    <div className="wrap-anywhere">
      {invitation ? (
        <p className="text-night">
          <strong>{invitation.invitedBy}</strong> invite à rejoindre le groupe{' '}
          <strong>{invitation.familyName}</strong>.
        </p>
      ) : (
        <p>Chargement…</p>
      )}
      {!guest ? (
        <>
          {guest === null && <p className="mt-4">Pour le rejoindre, il reste l’étape ci-dessous.</p>}
          {children}
        </>
      ) : (
        invitation && (
          <>
            <p ref={wasAsked ? focus : undefined} tabIndex={-1} className="mt-4 outline-none">
              Les membres du groupe verront le prénom <strong className="text-night">{guest.firstName}</strong>.
            </p>
            <div role="alert">
              {accept.isError && !accept.isPending && (
                <p className="mt-4 font-semibold text-night">
                  L’arrivée dans le groupe n’est pas confirmée. Vérifier la connexion Internet, puis réessayer.
                </p>
              )}
            </div>
            <button
              type="button"
              aria-disabled={accept.isPending}
              onClick={() => {
                // `accept.isPending` change un peu trop tard pour arrêter un double clic rapide.
                if (queryClient.isMutating({ mutationKey }) === 0) accept.mutate()
              }}
              className="mt-5 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
            >
              {accept.isPending ? 'Un instant…' : 'Rejoindre le groupe'}
            </button>
          </>
        )
      )}
    </div>
  )
}

function NextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="mt-6 inline-block rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
    >
      {children}
    </Link>
  )
}
