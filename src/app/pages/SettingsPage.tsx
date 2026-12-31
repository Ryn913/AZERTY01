import { Page } from '../../components/Page'
import { CityPicker } from '../../features/prayer-times/CityPicker'

export function SettingsPage() {
  return (
    <Page title="Réglages">
      <CityPicker />
    </Page>
  )
}
