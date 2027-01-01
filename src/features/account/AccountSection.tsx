import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { OpenInBrowser } from '../../components/OpenInBrowser'
import { RetryMessage } from '../../components/RetryMessage'
import { isInAppBrowser } from '../../lib/inAppBrowser'
import { GoogleLogo } from './GoogleLogo'
import { ProfileSection } from './ProfileSection'

const QUERY_KEY = ['account']

const focus = (element: HTMLElement | null) => element?.focus()

/** Connexion et déconnexion. Le reste de l'application marche sans compte. */
export function AccountSection() {
  const queryClient = useQueryClient()
  // Google renvoie ici avec un code, ou avec une erreur si la personne a refusé.
  const [isBackFromGoogle] = useState(() => /[?&#](code|error)=/.test(window.location.href))
  const [isErased, setIsErased] = useState(false)

  const { data: account, errorUpdateCount, isFetching, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await import('./session')).readAccount(),
    // La session est gardée sur l'appareil : la relire est rapide et marche hors ligne.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
  const signOut = useMutation({
    mutationFn: async () => (await import('./session')).signOut(),
    networkMode: 'always',
    onSuccess: () => forgetAccount(),
  })
  const forgetAccount = () => {
    queryClient.removeQueries({ queryKey: ['profile'] })
    queryClient.setQueryData(QUERY_KEY, null)
  }

  const isRead = account !== undefined
  useEffect(() => {
    // Sinon, recharger la page afficherait encore le résultat de l'ancien essai.
    if (isRead && isBackFromGoogle) {
      window.history.replaceState(window.history.state, '', window.location.pathname)
    }
  }, [isRead, isBackFromGoogle])

  return (
    <section className="mt-10 border-t border-moon pt-8 wrap-anywhere">
      <h2 className="text-xl font-bold text-night">Compte</h2>
      {account ? (
        <>
          {/* Au retour de Google, le focus montre le résultat, plus bas dans l'écran. */}
          <p
            ref={isBackFromGoogle ? focus : undefined}
            tabIndex={-1}
            className="mt-1 outline-none"
          >
            Connecté avec <strong className="text-night">{account.email}</strong>.
          </p>
          <ProfileSection
            key={account.id}
            userId={account.id}
            onErased={() => {
              setIsErased(true)
              forgetAccount()
            }}
          />
          <button
            type="button"
            onClick={() => signOut.mutate()}
            className="mt-4 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
          >
            Se déconnecter
          </button>
        </>
      ) : isRead ? (
        <>
          {signOut.isSuccess || isErased ? (
            <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
              {isErased ? 'Le compte est effacé.' : 'Cet appareil est déconnecté.'}
            </p>
          ) : (
            isBackFromGoogle && (
              <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
                La connexion avec Google n’a pas abouti. Il est possible de réessayer.
              </p>
            )
          )}
          <p className="mt-1">
            Les horaires et le contenu du jour sont disponibles sans compte.
          </p>
          {isInAppBrowser(navigator.userAgent) ? (
            <OpenInBrowser
              title="Pour se connecter, ouvrir cette page dans Safari ou Chrome."
              reason="Google refuse la connexion à l’intérieur d’une autre application."
              browser="Safari ou Chrome"
              path="/reglages"
            />
          ) : (
            <SignInButton />
          )}
        </>
      ) : errorUpdateCount > 0 ? (
        <div className="mt-4">
          <RetryMessage
            title="Impossible de vérifier le compte pour le moment."
            isRetrying={isFetching}
            onRetry={refetch}
          />
        </div>
      ) : (
        <p className="mt-1">Chargement…</p>
      )}
    </section>
  )
}

function SignInButton() {
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async () => (await import('./session')).signInWithGoogle(),
    networkMode: 'always',
  })

  return (
    <>
      <button
        type="button"
        aria-disabled={isPending}
        onClick={() => {
          if (!isPending) mutate()
        }}
        className="mt-4 flex items-center gap-3 rounded-lg border-2 border-slate bg-white px-5 py-3 font-semibold text-night"
      >
        <GoogleLogo />
        Se connecter avec Google
      </button>
      <p className="mt-3 text-base text-slate">
        Google transmet l’adresse e-mail, le nom et la photo. Un accord est demandé juste après. En cas de
        refus, le compte est effacé.
      </p>
      <div role="alert">
        {isError && !isPending && (
          <p className="mt-3 font-semibold text-night">
            La connexion n’a pas pu commencer. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
      </div>
    </>
  )
}
