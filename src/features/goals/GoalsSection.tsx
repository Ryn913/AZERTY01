import { useState } from 'react'
import { RetryMessage } from '../../components/RetryMessage'
import { GoalForm } from './GoalForm'
import { GoalProgress } from './GoalProgress'
import type { Goal } from './goals'
import { useGoalChange, useGoals } from './useGoals'

const focus = (element: HTMLElement | null) => element?.focus()

type GoalsSectionProps = {
  userId: string
  today: string
  /** Dates proposées pour un nouvel objectif. */
  ramadan: { start: string; end: string }
}

/** Les objectifs personnels : les créer, les suivre, les changer et les supprimer. */
export function GoalsSection({ userId, today, ramadan }: GoalsSectionProps) {
  const { data: goals, isError, errorUpdateCount, isFetching, refetch } = useGoals(userId)
  const create = useGoalChange(userId)
  // Choisi ici et non par la base : réessayer après une coupure ne crée pas un deuxième objectif.
  const [newId, setNewId] = useState(() => crypto.randomUUID())
  const [isAdding, setIsAdding] = useState(false)
  const [deletedId, setDeletedId] = useState<string>()

  if (!goals) {
    return errorUpdateCount > 0 ? (
      <RetryMessage
        title="Impossible de lire les objectifs pour le moment."
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <p>Chargement…</p>
    )
  }

  // Seule la liste relue fait foi, même si la réponse d'un changement s'est perdue.
  const isListed = (goalId: string) => goals.some(({ id }) => id === goalId)
  const isCreated = isListed(newId)
  const isDeleted = deletedId !== undefined && !isListed(deletedId)
  const notice = isDeleted ? 'L’objectif est supprimé.' : isCreated && 'L’objectif est créé.'
  const isDuringRamadan = today <= ramadan.end

  return (
    <div className="wrap-anywhere">
      {notice && (
        <p key={notice} ref={focus} tabIndex={-1} className="mb-4 font-semibold text-night outline-none">
          {notice}
        </p>
      )}
      <GoalsIntro />
      {isError && (
        <p className="mt-4">
          Les objectifs n’ont pas pu être mis à jour. Vérifier la connexion Internet.
        </p>
      )}

      <ul className="mt-6 space-y-5 empty:hidden">
        {goals.map((goal) => (
          <li key={goal.id} className="rounded-lg border border-moon bg-white p-5">
            <GoalProgress userId={userId} goal={goal} today={today} heading="h2" />
            <EditGoal
              userId={userId}
              goal={goal}
              onDelete={() => {
                setDeletedId(goal.id)
                setIsAdding(false)
              }}
            />
          </li>
        ))}
      </ul>

      {!isCreated && (isAdding || goals.length === 0) ? (
        <section className="mt-8 border-t border-moon pt-8">
          <h2 className="text-xl font-bold text-night">Nouvel objectif</h2>
          <GoalForm
            key={newId}
            fields={{
              type: 'juz',
              title: 'Finir le Coran',
              target: 30,
              start_date: isDuringRamadan && today < ramadan.start ? ramadan.start : today,
              end_date: isDuringRamadan ? ramadan.end : '',
            }}
            canChangeUnit
            submitLabel="Créer l’objectif"
            isSaving={create.isPending}
            hasFailed={create.isError}
            onSave={(fields) => {
              setDeletedId(undefined)
              create.mutate(({ createGoal }) => createGoal(userId, newId, fields))
            }}
          />
        </section>
      ) : (
        <button
          type="button"
          onClick={() => {
            create.reset()
            setDeletedId(undefined)
            setNewId(crypto.randomUUID())
            setIsAdding(true)
          }}
          className="mt-6 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
        >
          Ajouter un objectif
        </button>
      )}
    </div>
  )
}

/** À quoi sert un objectif, et qui le voit. */
export function GoalsIntro() {
  return (
    <p>
      Choisir une lecture, puis noter son avancée chaque jour.{' '}
      <strong className="text-night">
        Ces objectifs sont privés : personne d’autre ne les voit, même dans le groupe familial.
      </strong>
    </p>
  )
}

type EditGoalProps = { userId: string; goal: Goal; onDelete: () => void }

function EditGoal({ userId, goal, onDelete }: EditGoalProps) {
  const update = useGoalChange(userId)
  const remove = useGoalChange(userId)

  return (
    <details>
      <summary className="py-[0.625em] font-semibold text-night">Modifier ou supprimer</summary>
      <GoalForm
        fields={goal}
        submitLabel="Enregistrer les changements"
        isSaving={update.isPending}
        hasFailed={update.isError}
        onSave={(fields) => update.mutate(({ updateGoal }) => updateGoal(goal.id, fields))}
      />
      <div role="status">{update.isSuccess && <p className="mt-3 text-night">L’objectif est modifié.</p>}</div>
      <details className="mt-3">
        <summary className="py-[0.625em] font-semibold text-night">Supprimer l’objectif</summary>
        <p>L’objectif et son avancée seront effacés. On ne peut pas revenir en arrière.</p>
        <button
          type="button"
          aria-disabled={remove.isPending}
          onClick={() => {
            if (remove.isPending) return
            onDelete()
            remove.mutate(({ deleteGoal }) => deleteGoal(goal.id))
          }}
          className="mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
        >
          {remove.isPending ? 'Suppression…' : 'Supprimer définitivement'}
        </button>
        <div role="alert">
          {remove.isError && (
            <p className="mt-3 font-semibold text-night">
              La suppression n’est pas confirmée. Vérifier la connexion Internet, puis réessayer.
            </p>
          )}
        </div>
      </details>
    </details>
  )
}
