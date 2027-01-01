import { useId, useState, type ReactNode } from 'react'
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
  /** Avec le Premium ou pendant l'essai : plusieurs objectifs, tous modifiables. */
  isPremium: boolean
  today: string
  /** Dates proposées pour un nouvel objectif. */
  ramadan: { start: string; end: string }
}

/** Les objectifs du groupe : le propriétaire les crée, chacun prend des parts et les coche. */
export function SharedGoals(props: SharedGoalsProps) {
  const { userId, familyId, members, isOwner, isPremium, today, ramadan } = props
  const { data: goals, isError, errorUpdateCount, isFetching, refetch } = useSharedGoals(userId, familyId)
  const create = useSharedGoalChange(userId, familyId)
  // Choisi ici et non par la base : réessayer après une coupure ne crée pas un deuxième objectif.
  const [newId, setNewId] = useState(() => crypto.randomUUID())
  const [isAdding, setIsAdding] = useState(false)
  /** Le dernier changement demandé, pour dire quand il est fait. */
  const [last, setLast] = useState<{ type: 'create' | 'delete' | 'choose'; id: string }>()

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

  const notice = last && describeChange(last.type, goals.find(({ id }) => id === last.id))
  const isDuringRamadan = today <= ramadan.end
  const ownerName = members.find((member) => member.isOwner)?.firstName ?? 'Le propriétaire du groupe'
  // La base applique la même règle : sans Premium, un seul objectif modifiable.
  const canAdd = isOwner && (isPremium || !goals.some((goal) => goal.is_active))
  const isCreated = goals.some(({ id }) => id === newId)
  const openForm = () => {
    create.reset()
    setLast(undefined)
    setNewId(crypto.randomUUID())
    setIsAdding(true)
  }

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
      <div>
        {goals.map((goal) => {
          const canEdit = isPremium || goal.is_active
          return (
            <GoalParts
              key={goal.id}
              userId={userId}
              familyId={familyId}
              members={members}
              goal={goal}
              canEdit={canEdit}
              notice={
                !canEdit && (
                  <ReadOnlyNotice
                    userId={userId}
                    familyId={familyId}
                    goal={goal}
                    isOwner={isOwner}
                    ownerName={ownerName}
                    onChoose={() => setLast({ type: 'choose', id: goal.id })}
                  />
                )
              }
            >
              {isOwner && canEdit && (
                <EditSharedGoal
                  userId={userId}
                  familyId={familyId}
                  goal={goal}
                  onDelete={() => {
                    setLast({ type: 'delete', id: goal.id })
                    setIsAdding(false)
                    setNewId(crypto.randomUUID())
                  }}
                />
              )}
            </GoalParts>
          )
        })}
      </div>

      {canAdd && !isCreated && (isAdding || goals.length === 0) && (
        <section className={`border-t border-moon pt-8 ${goals.length > 0 ? 'mt-10' : ''}`}>
          {/* Le bouton « Ajouter » a disparu : le focus continue ici. */}
          <h2
            ref={isAdding ? focus : undefined}
            tabIndex={-1}
            className="text-xl font-bold text-night outline-none"
          >
            Nouvel objectif commun
          </h2>
          <GoalForm
            key={newId}
            fields={{
              type: 'juz',
              // Deux objectifs du même nom se confondraient : le deuxième est à nommer.
              title: goals.length === 0 ? 'Finir le Coran' : '',
              target: MAX_JUZ,
              start_date: isDuringRamadan && today < ramadan.start ? ramadan.start : today,
              end_date: isDuringRamadan ? ramadan.end : '',
            }}
            maxTarget={MAX_JUZ}
            submitLabel="Créer l’objectif"
            isSaving={create.isPending}
            hasFailed={create.isError}
            onSave={(fields) => {
              setLast({ type: 'create', id: newId })
              create.mutate(({ createSharedGoal }) => createSharedGoal(familyId, newId, fields))
            }}
          />
        </section>
      )}
      {canAdd && goals.length > 0 && (isCreated || !isAdding) && (
        <button
          type="button"
          onClick={openForm}
          className="mt-10 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
        >
          Ajouter un objectif commun
        </button>
      )}
      {!isOwner && goals.length === 0 && (
        <p>Pas encore d’objectif commun. {ownerName} peut en créer un.</p>
      )}
    </div>
  )
}

/** Seule la liste relue fait foi, même si la réponse d'un changement s'est perdue. */
function describeChange(type: 'create' | 'delete' | 'choose', goal?: SharedGoal) {
  switch (type) {
    case 'create':
      return goal && 'L’objectif est créé.'
    case 'delete':
      return goal ? undefined : 'L’objectif est supprimé.'
    case 'choose':
      return goal?.is_active ? `«\u00a0${goal.title}\u00a0» est maintenant l’objectif modifiable.` : undefined
  }
}

type ReadOnlyNoticeProps = {
  userId: string
  familyId: string
  goal: SharedGoal
  isOwner: boolean
  ownerName: string
  onChoose: () => void
}

/** Après l'essai : pourquoi cet objectif se lit seulement, et comment le choisir. */
function ReadOnlyNotice(props: ReadOnlyNoticeProps) {
  const { userId, familyId, goal, isOwner, ownerName, onChoose } = props
  const choose = useSharedGoalChange(userId, familyId)

  return (
    <div className="mt-4">
      <p>
        <strong className="text-night">Lecture seule.</strong> Sans Premium, un seul objectif commun reste
        modifiable. Rien n’est effacé.
      </p>
      {isOwner ? (
        <>
          <button
            type="button"
            aria-disabled={choose.isPending}
            onClick={() => {
              if (choose.isPending) return
              onChoose()
              choose.mutate(({ chooseActiveGoal }) => chooseActiveGoal(goal.id))
            }}
            className="mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
          >
            {choose.isPending ? 'Un instant…' : 'Garder celui-ci modifiable'}
          </button>
          <p className="mt-2">L’autre passera en lecture seule. On peut changer d’avis plus tard.</p>
          <div role="alert">
            {choose.isError && !choose.isPending && (
              <p className="mt-3 font-semibold text-night">
                Le choix n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-2">{ownerName} peut choisir cet objectif à la place de l’autre.</p>
      )}
    </div>
  )
}

type GoalPartsProps = {
  userId: string
  familyId: string
  members: Member[]
  goal: SharedGoal
  canEdit: boolean
  /** Pourquoi l'objectif se lit seulement. */
  notice: ReactNode
  /** Modifier ou supprimer, pour le propriétaire. */
  children: ReactNode
}

/** L'avancée du groupe, puis les parts, toujours dans le même ordre. */
function GoalParts({ userId, familyId, members, goal, canEdit, notice, children }: GoalPartsProps) {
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
    <section aria-labelledby={id} className="not-first:mt-10 not-first:border-t not-first:border-moon not-first:pt-8">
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
      {notice}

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
        <p className="mt-3">
          Aucune part prise.{canEdit && <> Choisir dans «&nbsp;Toutes les parts&nbsp;».</>}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-moon border-y border-moon">
          {shown.map((number) => (
            <PartRow
              key={number}
              userId={userId}
              familyId={familyId}
              goal={goal}
              number={number}
              canEdit={canEdit}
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
      {children && <div className="mt-6">{children}</div>}
    </section>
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
