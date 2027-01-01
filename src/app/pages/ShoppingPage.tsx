import { Page } from '../../components/Page'
import { ShoppingIntro, ShoppingList } from '../../features/iftar/ShoppingList'
import { PremiumGate } from '../PremiumGate'

export function ShoppingPage() {
  return (
    <Page title="Liste de courses">
      <PremiumGate intro={<ShoppingIntro />} what="la liste">
        {({ userId, family, canEdit }) => (
          <ShoppingList userId={userId} familyId={family.id} canEdit={canEdit} />
        )}
      </PremiumGate>
    </Page>
  )
}
