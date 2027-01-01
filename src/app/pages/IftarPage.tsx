import { Link } from 'react-router'
import { Page } from '../../components/Page'
import { IftarIntro, IftarPlanning } from '../../features/iftar/IftarPlanning'
import { getRamadanDays } from '../../features/prayer-times/ramadan'
import { PremiumGate } from '../PremiumGate'
import { useRamadan } from '../useRamadan'

export function IftarPage() {
  const { today, start } = useRamadan()

  return (
    <Page title="Planning de l’iftar">
      <PremiumGate intro={<IftarIntro />} what="le planning">
        {({ userId, family, canEdit }) => (
          <>
            <IftarPlanning
              userId={userId}
              familyId={family.id}
              members={family.members}
              today={today}
              days={getRamadanDays(start)}
              canEdit={canEdit}
            />
            <Link
              to="/courses"
              className="mt-8 inline-block rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
            >
              Ouvrir la liste de courses
            </Link>
          </>
        )}
      </PremiumGate>
    </Page>
  )
}
