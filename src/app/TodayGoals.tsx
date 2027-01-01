import { Link } from 'react-router'
import { useAccount, useProfile } from '../features/account/useAccount'
import { GoalsToday } from '../features/goals/GoalsToday'
import { useRamadan } from './useRamadan'

/** La part du jour de chaque objectif. Sans compte, ou en cas de panne, seulement le lien. */
export function TodayGoals() {
  const { today } = useRamadan()
  const { data: account } = useAccount()
  const { data: profile } = useProfile(account?.id)

  return (
    <section className="mt-10 border-t border-moon pt-8">
      <h2 className="text-xl font-bold text-night">Mes objectifs</h2>
      <p className="mt-1">Une lecture, un peu chaque jour. Personne d’autre ne voit ces objectifs.</p>
      {account && profile?.hasConsent && (
        <GoalsToday key={account.id} userId={account.id} today={today} />
      )}
      <Link
        to="/objectifs"
        className="mt-4 inline-block rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
      >
        Ouvrir mes objectifs
      </Link>
    </section>
  )
}
