import { Page } from '../../components/Page'
import { TodayTimes } from '../../features/prayer-times/TodayTimes'
import { CityGate } from '../CityGate'

export function TodayPage() {
  return (
    <Page title="Aujourd’hui">
      <CityGate>{(city, settings) => <TodayTimes city={city} settings={settings} />}</CityGate>
    </Page>
  )
}
