import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Page } from '../../components/Page'
import { AccountSection } from '../../features/account/AccountSection'
import { useAccount, useProfile } from '../../features/account/useAccount'
import { InvitationSection } from '../../features/family/InvitationSection'
import { loadInvitation, readToken, saveInvitation } from '../../features/family/pendingInvitation'

/** Ouverte par un lien d'invitation. La connexion et l'accord se font ici, sous l'invitation. */
export function JoinPage() {
  const { hash } = useLocation()
  // Au retour de Google, l'adresse ne contient plus l'invitation.
  const [saved] = useState(loadInvitation)
  const token = readToken(hash) ?? saved
  useEffect(() => {
    if (token) saveInvitation(token)
  }, [token])

  const { data: account } = useAccount()
  const { data: profile } = useProfile(account?.id)
  const needsAccount = account === null || profile?.hasConsent === false
  const guest =
    account && profile?.hasConsent
      ? { id: account.id, firstName: profile.firstName ?? '' }
      : needsAccount
        ? null
        : undefined

  return (
    <Page title="Invitation">
      <InvitationSection key={token} token={token} guest={guest}>
        <AccountSection />
      </InvitationSection>
    </Page>
  )
}
