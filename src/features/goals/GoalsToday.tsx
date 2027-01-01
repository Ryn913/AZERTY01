import { GoalProgress } from './GoalProgress'
import { useGoals } from './useGoals'

/** Les objectifs à suivre aujourd'hui. Un objectif terminé reste visible le jour où il se termine. */
export function GoalsToday({ userId, today }: { userId: string; today: string }) {
  const { data: goals = [] } = useGoals(userId)
  const current = goals.filter(
    ({ target, start_date, end_date, goal_progress }) =>
      start_date <= today &&
      today <= end_date &&
      goal_progress.reduce((left, { date, amount }) => (date < today ? left - amount : left), target) > 0,
  )
  if (current.length === 0) return null

  return (
    <ul className="mt-4 divide-y divide-moon border-y border-moon">
      {current.map((goal) => (
        <li key={goal.id} className="py-5 wrap-anywhere">
          <GoalProgress userId={userId} goal={goal} today={today} heading="h3" />
        </li>
      ))}
    </ul>
  )
}
