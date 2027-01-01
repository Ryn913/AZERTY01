import { Page } from '../../components/Page'
import { usePremium } from '../../features/billing/usePremium'
import type { Family } from '../../features/family/family'
import { SharedGoals, SharedGoalsIntro } from '../../features/goals/SharedGoals'
import { FamilyGate, Unread } from '../FamilyGate'
import { useRamadan } from '../useRamadan'

export function SharedGoalPage() {
  return (
    <Page title="Objectif commun">
      <FamilyGate intro={<SharedGoalsIntro />}>{(group) => <Goals {...group} />}</FamilyGate>
    </Page>
  )
}

type GoalsProps = { userId: string; family: Family; isOwner: boolean }

/** Gratuit pour un objectif. Le Premium en permet plusieurs. */
function Goals({ userId, family, isOwner }: GoalsProps) {
  const { today, start, end } = useRamadan()
  const { data: premium, ...query } = usePremium(userId, family.id)

  if (!premium) return <Unread {...query} />
  return (
    <div className="mt-6">
      <SharedGoals
        userId={userId}
        familyId={family.id}
        members={family.members}
        isOwner={isOwner}
        isPremium={premium.status === 'TRIAL'}
        today={today}
        ramadan={{ start, end }}
      />
    </div>
  )
}
