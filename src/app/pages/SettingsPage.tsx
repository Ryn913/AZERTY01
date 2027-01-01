import { Page } from '../../components/Page'
import { AccountSection } from '../../features/account/AccountSection'
import { InstallLink } from '../../features/install/InstallLink'
import { CityPicker } from '../../features/prayer-times/CityPicker'
import { SettingsForm } from '../../features/prayer-times/SettingsForm'

export function SettingsPage() {
  return (
    <Page title="Réglages">
      <CityPicker />
      <SettingsForm />
      <AccountSection />
      <InstallLink />
    </Page>
  )
}
