import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { RetryMessage } from '../../components/RetryMessage'
import { canReceiveNotifications } from '../../lib/pushSubscription'
import { PERSONAL_DATA } from '../../lib/queryClient'
import type { DeviceState } from './device'

const focus = (element: HTMLElement | null) => element?.focus()
const CHANGE_KEY = ['notifications']
const secondaryButton = 'rounded-lg border-2 border-night px-5 py-3 font-semibold text-night'

/** Active les notifications sur cet appareil. À afficher seulement après l'accord de la personne. */
export function NotificationsSection({ userId }: { userId: string }) {
  return (
    <section className="mt-10 border-t border-moon pt-8 wrap-anywhere">
      {/* Taille limitée par la largeur (vw) : avec un texte très agrandi, ce long mot n'est pas coupé. */}
      <h2 className="text-[min(1.25rem,11vw)] font-bold text-night">Notifications</h2>
      {canReceiveNotifications() ? (
        <ThisDevice userId={userId} />
      ) : (
        <>
          <p className="mt-1">
            Ici, les notifications ne sont pas disponibles. Sur iPhone et iPad, il faut d’abord ajouter
            l’application à l’écran d’accueil. Sur les autres appareils, l’ouvrir dans Chrome.
          </p>
          <Link
            to="/installer"
            className="mt-2 inline-block py-[0.625em] font-semibold text-night underline underline-offset-4"
          >
            Voir comment faire
          </Link>
        </>
      )}
    </section>
  )
}

function ThisDevice({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const stateKey = [PERSONAL_DATA, userId, 'notifications']
  const device = useQuery({
    queryKey: stateKey,
    queryFn: async () => (await import('./device')).readDevice(),
    // Relu à chaque retour : l'autorisation se change dans les réglages du téléphone.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })

  const showState = (state: DeviceState) => {
    sendTest.reset()
    queryClient.setQueryData(stateKey, state)
  }
  const readAgain = () => void queryClient.invalidateQueries({ queryKey: stateKey })
  const activate = useMutation({
    mutationKey: CHANGE_KEY,
    mutationFn: async (answer: Promise<NotificationPermission>): Promise<DeviceState> => {
      const permission = await answer
      if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'inactive'
      await (await import('./device')).registerDevice()
      return 'active'
    },
    networkMode: 'always',
    onSuccess: (state) => {
      deactivate.reset()
      showState(state)
    },
    onError: readAgain,
  })
  const deactivate = useMutation({
    mutationKey: CHANGE_KEY,
    mutationFn: async () => (await import('./device')).removeDevice(),
    networkMode: 'always',
    onSuccess: () => {
      activate.reset()
      showState('inactive')
    },
    onError: readAgain,
  })
  const sendTest = useMutation({
    mutationKey: CHANGE_KEY,
    mutationFn: async () => (await import('./device')).sendTest(),
    networkMode: 'always',
    // L'appareil a peut-être été retiré entre-temps.
    onError: readAgain,
  })

  /** Une seule demande à la fois, même avec deux appuis rapides. */
  const isFree = () => queryClient.isMutating({ mutationKey: CHANGE_KEY }) === 0

  if (!device.data) {
    return device.errorUpdateCount > 0 ? (
      <div className="mt-4">
        <RetryMessage
          title="Impossible de vérifier les notifications pour le moment."
          isRetrying={device.isFetching}
          onRetry={device.refetch}
        />
      </div>
    ) : (
      <p className="mt-1">Chargement…</p>
    )
  }

  return (
    <>
      {device.data === 'active' ? (
        <>
          <Result hasFocus={activate.isSuccess}>Cet appareil reçoit les notifications.</Result>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              aria-disabled={sendTest.isPending}
              onClick={() => {
                if (isFree()) sendTest.mutate()
              }}
              className={secondaryButton}
            >
              {sendTest.isPending ? 'Envoi…' : 'Envoyer un essai'}
            </button>
            <button
              type="button"
              aria-disabled={deactivate.isPending}
              onClick={() => {
                if (isFree()) deactivate.mutate()
              }}
              className="py-[0.625em] font-semibold text-night underline underline-offset-4"
            >
              {deactivate.isPending ? 'Désactivation…' : 'Désactiver'}
            </button>
          </div>
          <div role="status">
            {sendTest.isSuccess && (
              <p className="mt-3">
                <strong className="text-night">L’essai est envoyé.</strong> Il arrive en quelques secondes. Si
                rien n’apparaît, vérifier que le téléphone n’est pas en mode «&nbsp;Ne pas déranger&nbsp;».
              </p>
            )}
          </div>
        </>
      ) : device.data === 'blocked' ? (
        <>
          <Result hasFocus={activate.isSuccess}>Les notifications sont bloquées.</Result>
          <p className="mt-1">
            Pour les recevoir, ouvrir les réglages du téléphone, chercher cette application ou le
            navigateur, puis autoriser les notifications. Ensuite, revenir ici.
          </p>
        </>
      ) : (
        <>
          {deactivate.isSuccess && (
            <Result hasFocus>Cet appareil ne reçoit plus de notifications.</Result>
          )}
          <p className="mt-1">
            Cet appareil peut recevoir des messages, même quand l’application est fermée. Pour le moment, il
            s’agit seulement d’un essai&nbsp;: les rappels viendront ensuite.
          </p>
          <p className="mt-3">
            Pendant l’activation, le téléphone demande une autorisation. L’adresse d’envoi de cet appareil est
            ensuite enregistrée sur le compte. L’écran verrouillé ne montre aucun détail sur la famille.
          </p>
          <button
            type="button"
            aria-disabled={activate.isPending}
            onClick={() => {
              // Demandée pendant l'appui : un iPhone la refuse après une attente.
              if (isFree()) activate.mutate(Notification.requestPermission())
            }}
            className={`mt-4 ${secondaryButton}`}
          >
            {activate.isPending ? 'Activation…' : 'Activer les notifications'}
          </button>
          <div role="status">
            {activate.data === 'inactive' && (
              <p className="mt-3">L’autorisation n’a pas été donnée. Il est possible de réessayer.</p>
            )}
          </div>
        </>
      )}
      <div role="alert">
        {activate.isError && !activate.isPending && (
          <Failure>Les notifications n’ont pas pu être activées.</Failure>
        )}
        {deactivate.isError && !deactivate.isPending && (
          <Failure>Les notifications n’ont pas pu être désactivées.</Failure>
        )}
        {sendTest.isError && !sendTest.isPending && <Failure>L’essai n’est pas parti.</Failure>}
      </div>
    </>
  )
}

/** Le focus montre le résultat d'un appui, puisque le bouton a disparu. */
function Result({ hasFocus, children }: { hasFocus: boolean; children: ReactNode }) {
  return (
    <p
      ref={hasFocus ? focus : undefined}
      tabIndex={-1}
      className="mt-1 font-semibold text-night outline-none"
    >
      {children}
    </p>
  )
}

const Failure = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 font-semibold text-night">
    {children} Vérifier la connexion Internet, puis réessayer.
  </p>
)
