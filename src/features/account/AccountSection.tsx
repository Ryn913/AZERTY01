import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { OpenInBrowser } from '../../components/OpenInBrowser'
import { RetryMessage } from '../../components/RetryMessage'
import { isInAppBrowser } from '../../lib/inAppBrowser'
import { PERSONAL_DATA } from '../../lib/queryClient'
import { DeleteAccountSection } from './DeleteAccountSection'
import { GoogleLogo } from './GoogleLogo'
import { MyDataSection } from './MyDataSection'
import { ProfileSection } from './ProfileSection'
import { ACCOUNT_KEY, isBackFromGoogle, useAccount, useProfile } from './useAccount'

const focus = (element: HTMLElement | null) => element?.focus()

/** Connexion et déconnexion. Le reste de l'application marche sans compte. */
export function AccountSection() {
  const queryClient = useQueryClient()
  const [isBack] = useState(isBackFromGoogle)
  const [isErased, setIsErased] = useState(false)

  const { data: account, errorUpdateCount, isFetching, refetch } = useAccount()
  const { data: profile } = useProfile(account?.id)
  const signOut = useMutation({
    mutationFn: async () => (await import('./session')).signOut(),
    networkMode: 'always',
    onSuccess: () => forgetAccount(),
  })
  const forgetAccount = () => {
    queryClient.removeQueries({ queryKey: [PERSONAL_DATA] })
    queryClient.setQueryData(ACCOUNT_KEY, null)
  }
  const showErased = () => {
    setIsErased(true)
    forgetAccount()
  }

  const isRead = account !== undefined
  useEffect(() => {
    // Sinon, recharger la page afficherait encore le résultat de l'ancien essai.
    if (isRead && isBack) {
      window.history.replaceState(window.history.state, '', window.location.pathname)
    }
  }, [isRead, isBack])

  return (
    <section className="mt-10 border-t border-moon pt-8 wrap-anywhere">
      {/* Les autres écrans ouvrent cette partie avec « /reglages#compte ». */}
      <h2
        id="compte"
        tabIndex={-1}
        className="scroll-mt-5 text-xl font-bold text-night outline-none"
      >
        Compte
      </h2>
      {account ? (
        <>
          {/* Au retour de Google, le focus montre le résultat, plus bas dans l'écran. */}
          <p
            ref={isBack ? focus : undefined}
            tabIndex={-1}
            className="mt-1 outline-none"
          >
            Connecté avec <strong className="text-night">{account.email}</strong>.
          </p>
          <ProfileSection key={account.id} userId={account.id} onErased={showErased} />
          <MyDataSection />
          <button
            type="button"
            onClick={() => signOut.mutate()}
            className="mt-8 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
          >
            Se déconnecter
          </button>
          {/* Sans prénom, c'est « Refuser et effacer le compte » qui l'efface, plus haut. */}
          {profile && profile.firstName !== null && <DeleteAccountSection onErased={showErased} />}
        </>
      ) : isRead ? (
        <>
          {signOut.isSuccess || isErased ? (
            <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
              {isErased ? 'Le compte est effacé.' : 'Cet appareil est déconnecté.'}
            </p>
          ) : (
            isBack && (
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
              path={window.location.pathname + window.location.hash}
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
