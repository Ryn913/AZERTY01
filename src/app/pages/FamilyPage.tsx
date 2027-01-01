import type { ReactNode } from 'react'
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
                <Shortcuts title="Objectif commun" links={{ '/objectif-commun': 'Ouvrir l’objectif commun' }}>
                  Se répartir une lecture, par exemple 30 juz, et avancer ensemble.
                </Shortcuts>
                <Shortcuts
                  title="Iftar"
                  links={{ '/iftar': 'Ouvrir le planning', '/courses': 'Ouvrir les courses' }}
                >
                  Qui cuisine, et quoi, jour par jour. Avec une liste de courses pour tous.
                </Shortcuts>
                <TrialSection userId={userId} familyId={familyId} isOwner={isOwner} />
              </>
            )}
          </FamilySection>
        )}
      </AccountGate>
    </Page>
  )
}

/** Les autres écrans du groupe : la barre du bas n'a pas la place pour eux. */
function Shortcuts({ title, links, children }: { title: string; links: Record<string, string>; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="text-lg font-bold text-night">{title}</h3>
      <p className="mt-1">{children}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {Object.entries(links).map(([to, label]) => (
          <Link
            key={to}
            to={to}
            className="rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
          >
            {label}
          </Link>
        ))}
      </div>
    </section>
  )
}
