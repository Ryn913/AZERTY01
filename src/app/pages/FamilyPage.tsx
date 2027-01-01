import { Page } from '../../components/Page'
import { FamilyIntro, FamilySection } from '../../features/family/FamilySection'
import { AccountGate } from '../AccountGate'

export function FamilyPage() {
  return (
    <Page title="Ma famille">
      <AccountGate intro={<FamilyIntro />}>
        {(userId) => <FamilySection key={userId} userId={userId} />}
      </AccountGate>
    </Page>
  )
}
