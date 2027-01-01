import { useId, useState } from 'react'
import { RetryMessage } from '../../components/RetryMessage'
import { formatDay } from '../../lib/formatDay'
import { EditGoal } from './EditGoal'
import { GoalForm } from './GoalForm'
import { PartRow } from './PartRow'
import { countParts, namePart, type SharedGoal } from './parts'
import { formatAmount } from './units'
import { useSharedGoalChange, useSharedGoals } from './useSharedGoals'

/** Un Coran a 30 juz. */
const MAX_JUZ = 30

const focus = (element: HTMLElement | null) => element?.focus()
/** Sans faire défiler : la liste ne doit pas bouger sous le doigt. */
const quietFocus = (element: HTMLElement | null) => element?.focus({ preventScroll: true })

type Member = { id: string; firstName: string; isOwner: boolean }

type SharedGoalsProps = {
  userId: string
  familyId: string
  members: Member[]
  isOwner: boolean
  today: string
  /** Dates proposées pour un nouvel objectif. */
  ramadan: { start: string; end: string }
}

/** L'objectif du groupe : le propriétaire le crée, chacun prend des parts et les coche. */
export function SharedGoals({ userId, familyId, members, isOwner, today, ramadan }: SharedGoalsProps) {
  const { data: goals, isError, errorUpdateCount, isFetching, refetch } = useSharedGoals(userId, familyId)
  const create = useSharedGoalChange(userId, familyId)
  // Choisi ici et non par la base : réessayer après une coupure ne crée pas un deuxième objectif.
  const [newId, setNewId] = useState(() => crypto.randomUUID())
  const [deletedId, setDeletedId] = useState<string>()

  if (!goals) {
    return errorUpdateCount > 0 ? (
      <RetryMessage
        title="Impossible de lire l’objectif commun pour le moment."
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <p>Chargement…</p>
    )
  }

  // Seule la liste relue fait foi, même si la réponse d'un changement s'est perdue.
  const isListed = (goalId: string) => goals.some(({ id }) => id === goalId)
  const isDeleted = deletedId !== undefined && !isListed(deletedId)
  const notice = isDeleted ? 'L’objectif est supprimé.' : isListed(newId) && 'L’objectif est créé.'
  const isDuringRamadan = today <= ramadan.end
  const owner = members.find((member) => member.isOwner)

  return (
    <div className="wrap-anywhere">
      {notice && (
        <p key={notice} ref={focus} tabIndex={-1} className="mb-4 font-semibold text-night outline-none">
          {notice}
        </p>
      )}
      {isError && (
        <p className="mb-4">L’objectif n’a pas pu être mis à jour. Vérifier la connexion Internet.</p>
      )}
      {goals.map((goal) => (
        <section key={goal.id}>
          <GoalParts userId={userId} familyId={familyId} members={members} goal={goal} />
          {isOwner && (
            <div className="mt-6">
              <EditSharedGoal
                userId={userId}
                familyId={familyId}
                goal={goal}
                onDelete={() => {
                  setDeletedId(goal.id)
                  setNewId(crypto.randomUUID())
                }}
              />
            </div>
          )}
        </section>
      ))}

      {goals.length === 0 &&
        (isOwner ? (
          <section className="border-t border-moon pt-8">
            <h2 className="text-xl font-bold text-night">Nouvel objectif commun</h2>
            <GoalForm
              key={newId}
              fields={{
                type: 'juz',
                title: 'Finir le Coran',
                target: MAX_JUZ,
                start_date: isDuringRamadan && today < ramadan.start ? ramadan.start : today,
                end_date: isDuringRamadan ? ramadan.end : '',
              }}
              maxTarget={MAX_JUZ}
              submitLabel="Créer l’objectif"
              isSaving={create.isPending}
              hasFailed={create.isError}
              onSave={(fields) => {
                setDeletedId(undefined)
                create.mutate(({ createSharedGoal }) => createSharedGoal(familyId, newId, fields))
              }}
            />
          </section>
        ) : (
          <p>
            Pas encore d’objectif commun. {owner ? `${owner.firstName} peut` : 'Le propriétaire du groupe peut'}{' '}
            en créer un.
          </p>
        ))}
    </div>
  )
}

type GoalPartsProps = { userId: string; familyId: string; members: Member[]; goal: SharedGoal }

/** L'avancée du groupe, puis les parts, toujours dans le même ordre. */
function GoalParts({ userId, familyId, members, goal }: GoalPartsProps) {
  const id = useId()
  const isMine = (number: number) =>
    goal.goal_parts.some((part) => part.part_number === number && part.assigned_to === userId)
  const numbers = Array.from({ length: goal.target }, (_, index) => index + 1)
  // Choisi à l'ouverture : prendre une première part ne doit pas changer la liste affichée.
  const [isMineOnly, setIsMineOnly] = useState(() => numbers.some(isMine))
  const [givenBack, setGivenBack] = useState<number>()

  const { read, free } = countParts(goal)
  const shown = isMineOnly ? numbers.filter(isMine) : numbers
  return (
    <>
      <h2 id={id} className="text-xl font-bold text-night">
        {goal.title}
      </h2>
      <p className="mt-1">
        Du {formatDay(goal.start_date, { day: 'numeric', month: 'long' })} au{' '}
        {formatDay(goal.end_date, { day: 'numeric', month: 'long' })}
      </p>
      <p id={`${id}-read`} className="mt-3 font-semibold text-night">
        {read === goal.target
          ? 'Tout est lu. L’objectif du groupe est terminé.'
          : `Le groupe a lu ${read} sur ${formatAmount(goal.target, goal.type)}.`}
      </p>
      <progress
        value={read}
        max={goal.target}
        aria-labelledby={`${id} ${id}-read`}
        className="mt-2 block h-3 w-full appearance-none overflow-hidden rounded-full bg-moon [&::-moz-progress-bar]:bg-night [&::-webkit-progress-bar]:bg-moon [&::-webkit-progress-value]:bg-night"
      />
      <p className="mt-2">{free > 0 ? `Encore libres\u00a0:\u00a0${free}.` : 'Tout est réparti.'}</p>

      <fieldset className="mt-6">
        <legend className="font-semibold text-night">Afficher</legend>
        <div className="flex flex-wrap gap-x-6">
          {[true, false].map((mineOnly) => (
            <label key={String(mineOnly)} className="flex items-center gap-3 py-3 text-night">
              <input
                type="radio"
                name={`${id}-shown`}
                checked={isMineOnly === mineOnly}
                onChange={() => {
                  setIsMineOnly(mineOnly)
                  setGivenBack(undefined)
                }}
                className="size-5 shrink-0 accent-night"
              />
              {mineOnly ? 'Mes parts' : 'Toutes les parts'}
            </label>
          ))}
        </div>
      </fieldset>
      {shown.length === 0 ? (
        <p className="mt-3">Aucune part prise. Choisir dans «&nbsp;Toutes les parts&nbsp;».</p>
      ) : (
        <ul className="mt-3 divide-y divide-moon border-y border-moon">
          {shown.map((number) => (
            <PartRow
              key={number}
              userId={userId}
              familyId={familyId}
              goal={goal}
              number={number}
              readerName={(readerId) => members.find((member) => member.id === readerId)?.firstName}
              // Dans « Mes parts », la ligne disparaît : il faut dire ce qui s'est passé.
              onGivenBack={() => isMineOnly && setGivenBack(number)}
            />
          ))}
        </ul>
      )}
      {givenBack !== undefined && !isMine(givenBack) && (
        <p
          key={givenBack}
          ref={quietFocus}
          tabIndex={-1}
          className="mt-4 font-semibold text-night outline-none"
        >
          {namePart(goal, givenBack)} est de nouveau libre. Un proche peut le prendre.
        </p>
      )}
    </>
  )
}

type EditSharedGoalProps = { userId: string; familyId: string; goal: SharedGoal; onDelete: () => void }

function EditSharedGoal({ userId, familyId, goal, onDelete }: EditSharedGoalProps) {
  const update = useSharedGoalChange(userId, familyId)
  const remove = useSharedGoalChange(userId, familyId)
  const isPartTaken = update.error && 'code' in update.error && update.error.code === 'PART_TAKEN'

  return (
    <EditGoal
      goal={goal}
      warning="L’objectif et les parts de tout le groupe seront effacés."
      maxTarget={MAX_JUZ}
      update={update}
      updateFailure={
        isPartTaken ? 'Une part au-delà de ce nombre est déjà prise. Il faut d’abord la rendre.' : undefined
      }
      remove={remove}
      onUpdate={(fields) => update.mutate(({ updateSharedGoal }) => updateSharedGoal(goal.id, fields))}
      onDelete={() => {
        onDelete()
        remove.mutate(({ deleteSharedGoal }) => deleteSharedGoal(goal.id))
      }}
    />
  )
}

/** À quoi sert l'objectif commun, et qui voit quoi. */
export function SharedGoalsIntro() {
  return (
    <p>
      Se répartir une lecture et avancer ensemble. Tout le groupe voit qui a pris chaque part, et ce qui est
      lu.
    </p>
  )
}
