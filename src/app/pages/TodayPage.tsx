import { Page } from '../../components/Page'
import { InstallLink } from '../../features/install/InstallLink'
import { TodayTimes } from '../../features/prayer-times/TodayTimes'
import { CityGate } from '../CityGate'
import { TodayContent } from '../TodayContent'
import { TodayGoals } from '../TodayGoals'

export function TodayPage() {
  return (
    <Page title="Aujourd’hui">
      <CityGate>{(city, settings) => <TodayTimes city={city} settings={settings} />}</CityGate>
      <TodayContent />
      <TodayGoals />
      <InstallLink onPhoneOnly />
    </Page>
  )
}
