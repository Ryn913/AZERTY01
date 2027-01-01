import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { RetryMessage } from '../components/RetryMessage'
import { usePremium } from '../features/billing/usePremium'
import type { Family } from '../features/family/family'
import { useFamily } from '../features/family/useFamily'
import { AccountGate } from './AccountGate'

type PremiumGateProps = {
  /** À quoi sert cet écran. */
  intro: ReactNode
  /** Ce que le Premium permet de remplir, par exemple « le planning ». */
  what: string
  children: (group: { userId: string; family: Family; canEdit: boolean }) => ReactNode
}

/** Affiche un écran Premium du groupe. Sans Premium, il se lit seulement, et l'écran dit pourquoi. */
export function PremiumGate({ intro, ...props }: PremiumGateProps) {
  return (
    <AccountGate intro={intro}>
      {(userId) => (
        <>
          {intro}
          <FamilyGate key={userId} userId={userId} {...props} />
        </>
      )}
    </AccountGate>
  )
}

function FamilyGate({ userId, what, children }: Omit<PremiumGateProps, 'intro'> & { userId: string }) {
  const { data: family, ...familyQuery } = useFamily(userId)
  const { data: premium, ...premiumQuery } = usePremium(userId, family?.id)

  if (family === null) {
    return (
      <>
        <p className="mt-4">Pour commencer, il faut un groupe familial.</p>
        <Link
          to="/famille"
          className="mt-6 inline-block rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
        >
          Ouvrir «&nbsp;Ma famille&nbsp;»
        </Link>
      </>
    )
  }
  if (!family || !premium) {
    const unread = family ? premiumQuery : familyQuery
    return (
      <div className="mt-6">
        {unread.errorUpdateCount > 0 ? (
          <RetryMessage
            title="Impossible de lire le groupe pour le moment."
            isRetrying={unread.isFetching}
            onRetry={unread.refetch}
          />
        ) : (
          <p>Chargement…</p>
        )}
      </div>
    )
  }

  const isOwner = family.members.some((member) => member.isOwner && member.id === userId)
  return (
    <>
      {premium.status === 'TRIAL_ENDED' && (
        <p className="mt-4">
          <strong className="text-night">L’essai gratuit est fini.</strong> On peut encore lire {what}, mais plus
          rien changer. Rien n’est effacé.
        </p>
      )}
      {premium.status === 'FREE' && (
        <p className="mt-4">
          <strong className="text-night">Remplir {what} fait partie du Premium.</strong>{' '}
          {isOwner ? (
            <>
              L’essai gratuit est dans{' '}
              <Link to="/famille" className="font-semibold text-night underline underline-offset-4">
                Ma famille
              </Link>
              .
            </>
          ) : (
            'Seul le propriétaire du groupe peut commencer l’essai gratuit.'
          )}
        </p>
      )}
      <div className="mt-6">{children({ userId, family, canEdit: premium.status === 'TRIAL' })}</div>
    </>
  )
}
