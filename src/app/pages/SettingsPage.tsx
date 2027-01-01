import { useState } from 'react'
import { Navigate } from 'react-router'
import { Page } from '../../components/Page'
import { AccountSection } from '../../features/account/AccountSection'
import { isBackFromGoogle } from '../../features/account/useAccount'
import { loadInvitation } from '../../features/family/pendingInvitation'
import { InstallLink } from '../../features/install/InstallLink'
import { CityPicker } from '../../features/prayer-times/CityPicker'
import { SettingsForm } from '../../features/prayer-times/SettingsForm'

export function SettingsPage() {
  // Google ramène toujours ici. Une personne invitée retourne à son invitation.
  const [isGuest] = useState(() => isBackFromGoogle() && loadInvitation() !== null)
  if (isGuest) {
    const { search, hash } = window.location
    return <Navigate to={{ pathname: '/rejoindre', search, hash }} replace />
  }

  return (
    <Page title="Réglages">
      <CityPicker />
      <SettingsForm />
      <AccountSection />
      <InstallLink />
    </Page>
  )
}
