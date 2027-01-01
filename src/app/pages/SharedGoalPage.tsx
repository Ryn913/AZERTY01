import { Page } from '../../components/Page'
import { SharedGoals, SharedGoalsIntro } from '../../features/goals/SharedGoals'
import { FamilyGate } from '../FamilyGate'
import { useRamadan } from '../useRamadan'

export function SharedGoalPage() {
  const { today, start, end } = useRamadan()

  return (
    <Page title="Objectif commun">
      <FamilyGate intro={<SharedGoalsIntro />}>
        {({ userId, family, isOwner }) => (
          <div className="mt-6">
            <SharedGoals
              userId={userId}
              familyId={family.id}
              members={family.members}
              isOwner={isOwner}
              today={today}
              ramadan={{ start, end }}
            />
          </div>
        )}
      </FamilyGate>
    </Page>
  )
}
