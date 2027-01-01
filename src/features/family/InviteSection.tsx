import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CopyLink } from '../../components/CopyLink'
import { PERSONAL_DATA } from '../../lib/queryClient'
import { share } from '../../lib/sendFile'

const focus = (element: HTMLElement | null) => element?.focus()
const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })

type InviteSectionProps = {
  userId: string
  family: { id: string; name: string }
  isFull: boolean
}

/** Pour le propriétaire : envoyer un lien d'invitation, ou annuler ceux déjà envoyés. */
export function InviteSection({ userId, family, isFull }: InviteSectionProps) {
  const queryClient = useQueryClient()
  const queryKey = [PERSONAL_DATA, userId, 'invitations']
  // Sans attendre la relecture : hors ligne, elle fait plusieurs essais, et le message d'erreur tarderait.
  const refreshAll = () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] })

  const { data: sent = [], isError } = useQuery({
    queryKey,
    queryFn: async () => (await import('./invitation')).readInvitations(),
    networkMode: 'always',
    refetchOnReconnect: true,
  })
  const create = useMutation({
    mutationKey: queryKey,
    mutationFn: async () => (await import('./invitation')).createInvitation(family.id),
    networkMode: 'always',
    onSuccess: (link) => {
      revoke.reset()
      void queryClient.invalidateQueries({ queryKey })
      // Ouvre le menu tout de suite. Si l'appareil refuse, les boutons restent affichés.
      void sendLink(link)
    },
    // La personne n'est peut-être plus propriétaire du groupe.
    onError: refreshAll,
  })
  const revoke = useMutation({
    mutationFn: async () =>
      (await import('./invitation')).revokeInvitations(sent.map((invitation) => invitation.id)),
    networkMode: 'always',
    onSuccess: () => {
      create.reset()
      queryClient.setQueryData(queryKey, [])
    },
    // Une partie des liens est peut-être déjà annulée.
    onError: refreshAll,
  })

  const sendLink = (link: string) =>
    share({ text: `Invitation au groupe « ${family.name} » sur Ramadan en famille :`, url: link })

  const [lastSent] = sent
  return (
    <section className="mt-8">
      <h3 className="text-lg font-bold text-night">Invitation</h3>
      {isFull ? (
        <p className="mt-1">Il n’y a plus de place dans le groupe.</p>
      ) : create.data ? (
        <>
          <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
            Le lien est prêt.
          </p>
          <p>
            Il marche pendant 7 jours, pour plusieurs personnes. Toute personne qui a ce lien peut rejoindre
            le groupe.
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-6">
            {'share' in navigator && (
              <button
                type="button"
                onClick={() => void sendLink(create.data)}
                className="mt-2 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
              >
                Partager le lien
              </button>
            )}
            <div>
              <CopyLink link={create.data} next="Il reste à le coller dans WhatsApp ou dans un message." />
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1">Un lien à envoyer sur WhatsApp ou par message.</p>
          <div role="alert">
            {create.isError && !create.isPending && (
              <p className="mt-3 font-semibold text-night">
                Le lien n’a pas pu être créé. Vérifier la connexion Internet, puis réessayer.
              </p>
            )}
          </div>
          <button
            type="button"
            aria-disabled={create.isPending}
            onClick={() => {
              // `create.isPending` change un peu trop tard pour arrêter un double clic rapide.
              if (queryClient.isMutating({ mutationKey: queryKey }) === 0) create.mutate()
            }}
            className="mt-4 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
          >
            {create.isPending ? 'Création du lien…' : 'Inviter un proche'}
          </button>
        </>
      )}

      {revoke.isSuccess && (
        <p ref={focus} tabIndex={-1} className="mt-4 font-semibold text-night outline-none">
          Les liens envoyés sont annulés.
        </p>
      )}
      {isError && <p className="mt-4">Impossible de voir les liens déjà envoyés pour le moment.</p>}
      {lastSent && (
        <details className="mt-4">
          <summary className="cursor-pointer py-3 font-semibold text-night">
            Annuler les liens envoyés
          </summary>
          <p>
            {sent.length > 1
              ? `${sent.length} liens marchent encore, le dernier jusqu’au `
              : 'Un lien marche encore, jusqu’au '}
            {dayFormat.format(lastSent.expiresAt)}. Après l’annulation, plus personne ne peut les utiliser. Les
            membres du groupe y restent.
          </p>
          <div role="alert">
            {revoke.isError && !revoke.isPending && (
              <p className="mt-3 font-semibold text-night">
                L’annulation n’est pas confirmée. Vérifier la connexion Internet, puis réessayer.
              </p>
            )}
          </div>
          <button
            type="button"
            aria-disabled={revoke.isPending}
            onClick={() => {
              if (!revoke.isPending) revoke.mutate()
            }}
            className="mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
          >
            {revoke.isPending ? 'Annulation…' : 'Annuler les liens'}
          </button>
        </details>
      )}
    </section>
  )
}
