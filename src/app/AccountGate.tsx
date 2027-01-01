import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { RetryMessage } from '../components/RetryMessage'
import { useAccount, useProfile } from '../features/account/useAccount'

type AccountGateProps = {
  /** À quoi sert cet écran, pour une personne qui n'a pas encore de compte. */
  intro: ReactNode
  children: (userId: string) => ReactNode
}

/** Affiche l'écran à une personne connectée qui a donné son accord, ou dit ce qu'il reste à faire. */
export function AccountGate({ intro, children }: AccountGateProps) {
  const account = useAccount()
  const profile = useProfile(account.data?.id)

  if (account.data === null) {
    return (
      <NextStep intro={intro} label="Se connecter">
        Pour commencer, il faut se connecter.
      </NextStep>
    )
  }
  if (account.data && profile.data) {
    return profile.data.hasConsent ? (
      children(account.data.id)
    ) : (
      <NextStep intro={intro} label="Continuer">
        Le compte est connecté. Il reste à écrire un prénom et à donner un accord.
      </NextStep>
    )
  }

  const unread = account.data ? profile : account
  return unread.errorUpdateCount > 0 ? (
    <RetryMessage
      title="Impossible de vérifier le compte pour le moment."
      isRetrying={unread.isFetching}
      onRetry={unread.refetch}
    />
  ) : (
    <p>Chargement…</p>
  )
}

type NextStepProps = { intro: ReactNode; label: string; children: ReactNode }

function NextStep({ intro, label, children }: NextStepProps) {
  return (
    <>
      {intro}
      <p className="mt-4">{children}</p>
      <Link
        to="/reglages#compte"
        className="mt-6 inline-block rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
      >
        {label}
      </Link>
    </>
  )
}
