import { Page } from '../../components/Page'
import { GoalsIntro, GoalsSection } from '../../features/goals/GoalsSection'
import { AccountGate } from '../AccountGate'
import { useRamadan } from '../useRamadan'

export function GoalsPage() {
  const { today, start, end } = useRamadan()

  return (
    <Page title="Mes objectifs">
      <AccountGate intro={<GoalsIntro />}>
        {(userId) => (
          <GoalsSection key={userId} userId={userId} today={today} ramadan={{ start, end }} />
        )}
      </AccountGate>
    </Page>
  )
}
