import { useState } from 'react'
import { Navigate } from 'react-router'
import { Page } from '../../components/Page'
import { AccountSection } from '../../features/account/AccountSection'
import { isBackFromGoogle, useAccount, useProfile } from '../../features/account/useAccount'
import { loadInvitation } from '../../features/family/pendingInvitation'
import { InstallLink } from '../../features/install/InstallLink'
import { NotificationsSection } from '../../features/notifications/NotificationsSection'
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
      <Notifications />
      <InstallLink />
    </Page>
  )
}

/** Seulement avec un compte et un accord : la base refuse d'enregistrer un appareil sans eux. */
function Notifications() {
  const { data: account } = useAccount()
  const { data: profile } = useProfile(account?.id)
  return account && profile?.hasConsent ? (
    <NotificationsSection key={account.id} userId={account.id} />
  ) : null
}
