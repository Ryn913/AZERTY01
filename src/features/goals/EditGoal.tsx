import { GoalForm } from './GoalForm'
import type { GoalFields } from './goals'

/** Où en est un changement. */
type ChangeState = { isPending: boolean; isSuccess: boolean; isError: boolean }

type EditGoalProps = {
  goal: GoalFields
  /** Ce que la suppression efface. */
  warning: string
  maxTarget?: number
  update: ChangeState
  /** Pourquoi la modification a échoué, si ce n'est pas le réseau. */
  updateFailure?: string
  remove: ChangeState
  onUpdate: (fields: GoalFields) => void
  onDelete: () => void
}

/** Modifier ou supprimer un objectif, personnel ou commun. */
export function EditGoal(props: EditGoalProps) {
  const { goal, warning, maxTarget, update, updateFailure, remove, onUpdate, onDelete } = props

  return (
    <details>
      <summary className="py-[0.625em] font-semibold text-night">Modifier ou supprimer</summary>
      <GoalForm
        fields={goal}
        maxTarget={maxTarget}
        submitLabel="Enregistrer les changements"
        isSaving={update.isPending}
        hasFailed={update.isError}
        failure={updateFailure}
        onSave={onUpdate}
      />
      <div role="status">{update.isSuccess && <p className="mt-3 text-night">L’objectif est modifié.</p>}</div>
      <details className="mt-3">
        <summary className="py-[0.625em] font-semibold text-night">Supprimer l’objectif</summary>
        <p>{warning} On ne peut pas revenir en arrière.</p>
        <button
          type="button"
          aria-disabled={remove.isPending}
          onClick={() => {
            if (!remove.isPending) onDelete()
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
