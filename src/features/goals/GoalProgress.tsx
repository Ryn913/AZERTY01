import { useId, useState, type FormEvent } from 'react'
import { formatDay } from '../../lib/formatDay'
import type { Goal } from './goals'
import { getReadingPlan, type ReadingPlan } from './readingPlan'
import { formatAmount } from './units'
import { useGoalChange } from './useGoals'

const focus = (element: HTMLElement | null) => element?.focus()

type GoalProgressProps = {
  userId: string
  goal: Goal
  today: string
  heading: 'h2' | 'h3'
}

/** L'avancée d'un objectif, avec la part du jour à noter en un geste. */
export function GoalProgress({ userId, goal, today, heading: Heading }: GoalProgressProps) {
  const id = useId()
  const { mutate, isPending, isSuccess, isError } = useGoalChange(userId)
  const [asked, setAsked] = useState<number>()

  const plan = getReadingPlan(goal, goal.goal_progress, today)
  const doneToday = goal.goal_progress.find(({ date }) => date === today)?.amount ?? 0
  const most = doneToday + plan.remaining

  const note = (amount: number) => {
    if (isPending) return
    setAsked(amount)
    mutate((goals) => goals.noteProgress(goal.id, today, amount))
  }
  const sendOther = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    note(Number(new FormData(event.currentTarget).get('amount')))
  }

  return (
    <>
      <Heading id={id} className="text-xl font-bold text-night">
        {goal.title}
      </Heading>
      <p id={`${id}-done`} className="mt-1">
        {plan.done} sur {formatAmount(goal.target, goal.type)}
      </p>
      <progress
        value={plan.done}
        max={goal.target}
        aria-labelledby={`${id} ${id}-done`}
        className="mt-2 block h-3 w-full appearance-none overflow-hidden rounded-full bg-moon [&::-moz-progress-bar]:bg-night [&::-webkit-progress-bar]:bg-moon [&::-webkit-progress-value]:bg-night"
      />
      {/* Après un enregistrement, le focus montre le résultat. */}
      <p ref={isSuccess ? focus : undefined} tabIndex={-1} className="mt-3 text-night outline-none">
        {describe(plan, goal, today)}
      </p>

      {plan.today.left > 0 && (
        <button
          type="button"
          aria-disabled={isPending}
          aria-describedby={id}
          onClick={() => note(doneToday + plan.today.left)}
          className="mt-4 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
        >
          {isPending ? 'Enregistrement…' : 'C’est lu'}
        </button>
      )}
      <div role="alert">
        {/* La réponse a pu se perdre : si l'avancée est bien là, il n'y a rien à signaler. */}
        {isError && asked !== doneToday && (
          <p className="mt-3 font-semibold text-night">
            L’avancée n’est pas confirmée. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
      </div>

      {today >= goal.start_date && most > 0 && (
        <details className="mt-3">
          <summary className="py-[0.625em] font-semibold text-night">Noter une autre quantité</summary>
          <form key={doneToday} onSubmit={sendOther} className="mt-1">
            <label htmlFor={`${id}-amount`} className="block text-night">
              Total lu aujourd’hui, en {goal.type}
            </label>
            <div className="mt-2 flex flex-wrap gap-3">
              <input
                id={`${id}-amount`}
                name="amount"
                type="number"
                inputMode="numeric"
                required
                min={0}
                max={most}
                defaultValue={doneToday}
                className="w-[7em] max-w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night"
              />
              <button
                type="submit"
                aria-disabled={isPending}
                className="rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
              >
                Enregistrer
              </button>
            </div>
            {plan.remaining > 0 && (
              <button
                type="button"
                aria-disabled={isPending}
                onClick={() => note(most)}
                className="mt-2 py-[0.625em] font-semibold text-night underline underline-offset-4"
              >
                Tout est lu, terminer l’objectif
              </button>
            )}
          </form>
        </details>
      )}
    </>
  )
}

/** Où en est l'objectif. Ne parle jamais de retard : aucun écran ne doit faire un reproche. */
function describe({ remaining, today, nextDays }: ReadingPlan, goal: Goal, date: string) {
  const write = (amount = 0) => formatAmount(amount, goal.type)

  if (remaining === 0) return 'Objectif terminé.'
  if (date < goal.start_date) {
    return `Début le ${formatDay(goal.start_date)}. Part du premier jour : ${write(nextDays[0]?.amount)}.`
  }
  if (date > goal.end_date) {
    return `La période choisie est finie. Reste : ${write(remaining)}. Une nouvelle date de fin permet de continuer.`
  }
  if (today.left === 0) {
    return `La part du jour est lue. Demain : ${write(nextDays[0]?.amount)}.`
  }
  const part = `Part du jour : ${write(today.amount)}.`
  return today.left < today.amount ? `${part} Reste : ${write(today.left)}.` : part
}
