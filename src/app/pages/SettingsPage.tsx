import { Page } from '../../components/Page'
import { CityPicker } from '../../features/prayer-times/CityPicker'
import { SettingsForm } from '../../features/prayer-times/SettingsForm'

export function SettingsPage() {
  return (
    <Page title="Réglages">
      <CityPicker />
      <SettingsForm />
    </Page>
  )
}
