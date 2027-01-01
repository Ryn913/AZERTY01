import { Link } from 'react-router'
import { Page } from '../../components/Page'
import { TrialSection } from '../../features/billing/TrialSection'
import { FamilyIntro, FamilySection } from '../../features/family/FamilySection'
import { AccountGate } from '../AccountGate'

export function FamilyPage() {
  return (
    <Page title="Ma famille">
      <AccountGate intro={<FamilyIntro />}>
        {(userId) => (
          <FamilySection key={userId} userId={userId}>
            {(familyId, isOwner) => (
              <>
                <section className="mt-8">
                  <h3 className="text-lg font-bold text-night">Iftar</h3>
                  <p className="mt-1">Qui cuisine, et quoi, jour par jour. Avec une liste de courses pour tous.</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link
                      to="/iftar"
                      className="rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
                    >
                      Ouvrir le planning
                    </Link>
                    <Link
                      to="/courses"
                      className="rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
                    >
                      Ouvrir les courses
                    </Link>
                  </div>
                </section>
                <TrialSection userId={userId} familyId={familyId} isOwner={isOwner} />
              </>
            )}
          </FamilySection>
        )}
      </AccountGate>
    </Page>
  )
}
