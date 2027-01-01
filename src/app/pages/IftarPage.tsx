import { Link } from 'react-router'
import { Page } from '../../components/Page'
import { RetryMessage } from '../../components/RetryMessage'
import { usePremium } from '../../features/billing/usePremium'
import { useFamily } from '../../features/family/useFamily'
import { IftarIntro, IftarPlanning } from '../../features/iftar/IftarPlanning'
import { getRamadanDays } from '../../features/prayer-times/ramadan'
import { AccountGate } from '../AccountGate'
import { useRamadan } from '../useRamadan'

export function IftarPage() {
  return (
    <Page title="Planning de l’iftar">
      <AccountGate intro={<IftarIntro />}>
        {(userId) => <FamilyPlanning key={userId} userId={userId} />}
      </AccountGate>
    </Page>
  )
}

/** Le planning du groupe. Sans Premium, il se lit seulement, et l'écran dit pourquoi. */
function FamilyPlanning({ userId }: { userId: string }) {
  const { today, start } = useRamadan()
  const family = useFamily(userId)
  const premium = usePremium(userId, family.data?.id)

  if (family.data === null) {
    return (
      <>
        <IftarIntro />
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
  if (!family.data || !premium.data) {
    const unread = family.data ? premium : family
    return unread.errorUpdateCount > 0 ? (
      <RetryMessage
        title="Impossible de lire le groupe pour le moment."
        isRetrying={unread.isFetching}
        onRetry={unread.refetch}
      />
    ) : (
      <p>Chargement…</p>
    )
  }

  const { id, members } = family.data
  const { status } = premium.data
  const isOwner = members.some((member) => member.isOwner && member.id === userId)
  return (
    <>
      <IftarIntro />
      {status === 'TRIAL_ENDED' && (
        <p className="mt-4">
          <strong className="text-night">L’essai gratuit est fini.</strong> Le planning reste visible, mais il ne
          se modifie plus. Rien n’est effacé.
        </p>
      )}
      {status === 'FREE' && (
        <p className="mt-4">
          <strong className="text-night">Remplir le planning fait partie du Premium.</strong>{' '}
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
      <div className="mt-6">
        <IftarPlanning
          userId={userId}
          familyId={id}
          members={members}
          today={today}
          days={getRamadanDays(start)}
          canEdit={status === 'TRIAL'}
        />
      </div>
    </>
  )
}
