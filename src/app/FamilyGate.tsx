import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { RetryMessage } from '../components/RetryMessage'
import type { Family } from '../features/family/family'
import { useFamily } from '../features/family/useFamily'
import { AccountGate } from './AccountGate'

type FamilyGateProps = {
  /** À quoi sert cet écran. */
  intro: ReactNode
  children: (group: { userId: string; family: Family; isOwner: boolean }) => ReactNode
}

/** Affiche un écran du groupe à ses membres, ou dit ce qu'il reste à faire. */
export function FamilyGate({ intro, children }: FamilyGateProps) {
  return (
    <AccountGate intro={intro}>
      {(userId) => (
        <>
          {intro}
          <Group key={userId} userId={userId}>
            {children}
          </Group>
        </>
      )}
    </AccountGate>
  )
}

function Group({ userId, children }: Pick<FamilyGateProps, 'children'> & { userId: string }) {
  const { data: family, ...query } = useFamily(userId)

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
  if (!family) return <Unread {...query} />
  const isOwner = family.members.some((member) => member.isOwner && member.id === userId)
  return children({ userId, family, isOwner })
}

type UnreadProps = { errorUpdateCount: number; isFetching: boolean; refetch: () => unknown }

/** En attendant la première lecture, ou si elle échoue. */
export function Unread({ errorUpdateCount, isFetching, refetch }: UnreadProps) {
  return (
    <div className="mt-6">
      {errorUpdateCount > 0 ? (
        <RetryMessage
          title="Impossible de lire le groupe pour le moment."
          isRetrying={isFetching}
          onRetry={refetch}
        />
      ) : (
        <p>Chargement…</p>
      )}
    </div>
  )
}
