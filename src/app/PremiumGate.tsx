import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { usePremium } from '../features/billing/usePremium'
import type { Family } from '../features/family/family'
import { FamilyGate, Unread } from './FamilyGate'

type PremiumGateProps = {
  /** À quoi sert cet écran. */
  intro: ReactNode
  /** Ce que le Premium permet de remplir, par exemple « le planning ». */
  what: string
  children: (group: { userId: string; family: Family; canEdit: boolean }) => ReactNode
}

/** Affiche un écran Premium du groupe. Sans Premium, il se lit seulement, et l'écran dit pourquoi. */
export function PremiumGate({ intro, what, children }: PremiumGateProps) {
  return (
    <FamilyGate intro={intro}>
      {(group) => (
        <PremiumGroup {...group} what={what}>
          {children}
        </PremiumGroup>
      )}
    </FamilyGate>
  )
}

type PremiumGroupProps = Omit<PremiumGateProps, 'intro'> & { userId: string; family: Family; isOwner: boolean }

function PremiumGroup({ userId, family, isOwner, what, children }: PremiumGroupProps) {
  const { data: premium, ...query } = usePremium(userId, family.id)

  if (!premium) return <Unread {...query} />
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
