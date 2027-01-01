import { namePart, type SharedGoal } from './parts'
import { usePartChange } from './useSharedGoals'

/** PostgreSQL : cette ligne existe déjà, donc la part a déjà quelqu'un. */
const ALREADY_EXISTS = '23505'

/** Sans faire défiler : la liste ne doit pas bouger sous le doigt. */
const quietFocus = (element: HTMLElement | null) => element?.focus({ preventScroll: true })
const linkStyle = 'shrink-0 py-4 font-semibold text-night underline underline-offset-4'

type PartRowProps = {
  userId: string
  familyId: string
  goal: SharedGoal
  number: number
  canEdit: boolean
  readerName: (userId: string | null) => string | undefined
  onGivenBack: () => void
}

/** Une part : libre, à moi ou à un proche. */
export function PartRow(props: PartRowProps) {
  const { userId, familyId, goal, number, canEdit, readerName, onGivenBack } = props
  const change = usePartChange(userId, familyId, ({ type }) => {
    if (type === 'giveBack') onGivenBack()
  })
  const { last, request, send } = change
  const key = { goalId: goal.id, number }
  const name = namePart(goal, number)

  const part = goal.goal_parts.find((part) => part.part_number === number)
  const isMine = part?.assigned_to === userId
  const isTaken = change.error && 'code' in change.error && change.error.code === ALREADY_EXISTS
  // La case réagit tout de suite, même si le réseau est lent.
  const isRead = request?.type === 'read' ? request.isRead : Boolean(part?.completed_at)

  return (
    <li>
      <div className="flex flex-wrap items-start gap-x-4">
        {isMine && canEdit ? (
          <label className="flex min-w-0 flex-[1_1_10rem] items-start gap-3 py-4">
            <input
              // Après « Prendre », le bouton n'existe plus : le focus va à la case.
              ref={change.isSuccess && last?.type === 'take' ? quietFocus : undefined}
              type="checkbox"
              checked={isRead}
              onChange={() => send({ ...key, type: 'read', isRead: !isRead })}
              className="mt-1 size-5 shrink-0 accent-night"
            />
            <span>
              <span className="font-semibold text-night">{name}</span>{' '}
              <span className="block">{describeMine(isRead)}</span>
            </span>
          </label>
        ) : (
          <div className="flex min-w-0 flex-[1_1_10rem] items-start gap-3 py-4">
            <span aria-hidden="true" className="w-5 shrink-0 text-center font-bold text-night">
              {isRead && '✓'}
            </span>
            <p>
              <span className="font-semibold text-night">{name}</span>{' '}
              <span className="block">{isMine ? describeMine(isRead) : describe(part, readerName)}</span>
            </p>
          </div>
        )}
        {!part && canEdit && (
          <button
            ref={change.isSuccess && last?.type === 'giveBack' ? quietFocus : undefined}
            type="button"
            onClick={() => send({ ...key, type: 'take', userId })}
            className={linkStyle}
          >
            {request ? 'Un instant…' : 'Prendre'} <span className="sr-only">{name}</span>
          </button>
        )}
        {isMine && !isRead && canEdit && (
          <button type="button" onClick={() => send({ ...key, type: 'giveBack' })} className={linkStyle}>
            Rendre <span className="sr-only">{name}</span>
          </button>
        )}
      </div>
      <div role="alert">
        {change.isError && last && !isDone() && (
          <p className="pb-4 font-semibold text-night">
            {last.type === 'take' && (isTaken || part)
              ? 'Un proche vient de prendre cette part.'
              : 'Ce changement n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.'}
          </p>
        )}
      </div>
    </li>
  )

  /** La réponse a pu se perdre : si le changement est bien là, il n'y a rien à signaler. */
  function isDone() {
    switch (last?.type) {
      case 'take':
        return isMine
      case 'read':
        return Boolean(part?.completed_at) === last.isRead
      case 'giveBack':
        return !part
    }
  }
}

const describeMine = (isRead: boolean) => (isRead ? 'Lu par moi' : 'À moi, pas encore lu')

function describe(part: SharedGoal['goal_parts'][number] | undefined, readerName: PartRowProps['readerName']) {
  if (!part) return 'Libre'
  const reader = readerName(part.assigned_to)
  if (part.completed_at) return reader ? `Lu par ${reader}` : 'Lu'
  return reader ? `Pris par ${reader}` : 'Pris'
}
