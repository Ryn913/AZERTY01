import { Page } from '../../components/Page'
import { MonthTimes } from '../../features/prayer-times/MonthTimes'
import { CityGate } from '../CityGate'

export function MonthPage() {
  return (
    <Page title="Mois">
      <CityGate>{(city, settings) => <MonthTimes city={city} settings={settings} />}</CityGate>
    </Page>
  )
}
