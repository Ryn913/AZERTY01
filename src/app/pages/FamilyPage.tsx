import { Page } from '../../components/Page'
import { TrialSection } from '../../features/billing/TrialSection'
import { FamilyIntro, FamilySection } from '../../features/family/FamilySection'
import { AccountGate } from '../AccountGate'

export function FamilyPage() {
  return (
    <Page title="Ma famille">
      <AccountGate intro={<FamilyIntro />}>
        {(userId) => (
          <FamilySection key={userId} userId={userId}>
            {(familyId, isOwner) => <TrialSection userId={userId} familyId={familyId} isOwner={isOwner} />}
          </FamilySection>
        )}
      </AccountGate>
    </Page>
  )
}
