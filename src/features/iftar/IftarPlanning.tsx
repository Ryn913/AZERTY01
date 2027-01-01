import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { RetryMessage } from '../../components/RetryMessage'
import { formatDay } from '../../lib/formatDay'
import { PERSONAL_DATA } from '../../lib/queryClient'
import type { Meal, MealFields } from './meals'
import { currentWeek, splitWeeks, weekLabel } from './weeks'

/** Même limite que dans la base. */
const MAX_MENU_LENGTH = 200
/** Les changements des proches apparaissent sans rien toucher, tant que l'écran est ouvert. */
const REFRESH_MS = 30_000

const focus = (element: HTMLElement | null) => element?.focus()
const fieldStyle = 'mt-2 block w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night'

type Member = { id: string; firstName: string }

type IftarPlanningProps = {
  userId: string
  familyId: string
  members: Member[]
  today: string
  /** Les jours du Ramadan, dans l'ordre. */
  days: string[]
  canEdit: boolean
}

/** Qui cuisine et quoi, une semaine à la fois. */
export function IftarPlanning({ userId, familyId, members, today, days, canEdit }: IftarPlanningProps) {
  const id = useId()
  const queryClient = useQueryClient()
  const queryKey = [PERSONAL_DATA, userId, 'iftar', familyId]
  const weeks = splitWeeks(days)
  const [weekIndex, setWeekIndex] = useState(() => currentWeek(weeks, today))

  const readMeals = async () =>
    (await import('./meals')).readMeals(familyId, days[0] ?? today, days.at(-1) ?? today)
  const { data: meals, isError, errorUpdateCount, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: readMeals,
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
    refetchInterval: REFRESH_MS,
  })

  if (!meals) {
    return errorUpdateCount > 0 ? (
      <RetryMessage
        title="Impossible de lire le planning pour le moment."
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <p>Chargement…</p>
    )
  }

  return (
    <div className="wrap-anywhere">
      <label htmlFor={id} className="block font-semibold text-night">
        Semaine
      </label>
      <select
        id={id}
        value={weekIndex}
        onChange={(event) => setWeekIndex(Number(event.target.value))}
        className={fieldStyle}
      >
        {weeks.map((week, index) => (
          <option key={week[0]} value={index}>
            {weekLabel(week)}
          </option>
        ))}
      </select>
      {isError && (
        <p className="mt-4">Le planning n’a pas pu être mis à jour. Vérifier la connexion Internet.</p>
      )}
      <ul className="mt-6 divide-y divide-moon border-y border-moon">
        {weeks[weekIndex]?.map((date) => (
          <Day
            key={date}
            date={date}
            isToday={date === today}
            meal={meals.find((meal) => meal.date === date)}
            members={members}
            userId={userId}
            canEdit={canEdit}
            mutationKey={[...queryKey, date]}
            save={async (before, after) => {
              await (await import('./meals')).saveMeal(familyId, date, before, after)
              const updated = await readMeals()
              // Une lecture commencée avant le changement donnerait l'ancien planning.
              await queryClient.cancelQueries({ queryKey })
              queryClient.setQueryData<Meal[]>(queryKey, updated)
            }}
          />
        ))}
      </ul>
    </div>
  )
}

type DayProps = {
  date: string
  isToday: boolean
  meal?: Meal
  members: Member[]
  userId: string
  canEdit: boolean
  mutationKey: string[]
  save: (before: MealFields, after: MealFields) => Promise<void>
}

function Day({ date, isToday, meal, members, userId, canEdit, mutationKey, save }: DayProps) {
  const queryClient = useQueryClient()
  const [isOpen, setIsOpen] = useState(false)
  const [isCancelled, setIsCancelled] = useState(false)
  const change = useMutation({
    mutationKey,
    mutationFn: ({ before, after }: { before: MealFields; after: MealFields }) => save(before, after),
    networkMode: 'always',
    onSuccess: () => setIsOpen(false),
    // C'est peut-être fait quand même, ou l'essai vient de finir.
    // Sans attendre la relecture : hors ligne, elle fait plusieurs essais, et le message tarderait.
    onError: () => void queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] }),
  })

  const cook = members.find((member) => member.id === meal?.cook_id)
  const isPlanned = Boolean(cook ?? meal?.menu)
  return (
    <li className="py-5">
      <h2 className="font-bold text-night first-letter:uppercase">{formatDay(date)}</h2>
      {isToday && (
        <p className="flex items-center gap-2 text-base font-semibold text-night">
          <span
            aria-hidden="true"
            className="h-[10px] w-[20px] shrink-0 rounded-t-full border-2 border-night bg-saffron"
          />
          Aujourd’hui
        </p>
      )}
      {isOpen && canEdit ? (
        <MealForm
          meal={meal}
          members={members}
          userId={userId}
          isSaving={change.isPending}
          hasFailed={change.isError}
          onSave={(before, after) => {
            // `isPending` change un peu trop tard pour arrêter un double clic rapide.
            if (queryClient.isMutating({ mutationKey }) === 0) change.mutate({ before, after })
          }}
          onCancel={() => {
            setIsOpen(false)
            setIsCancelled(true)
          }}
        />
      ) : (
        <>
          {isPlanned ? (
            <>
              <p className="mt-1 whitespace-pre-line text-night">{meal?.menu ?? 'Menu pas encore choisi'}</p>
              <p>
                Cuisine&nbsp;:{' '}
                {cook ? `${cook.firstName}${cook.id === userId ? ' (moi)' : ''}` : 'pas encore décidé'}
              </p>
            </>
          ) : (
            <p className="mt-1">Rien de prévu</p>
          )}
          {change.isSuccess && (
            <p ref={focus} tabIndex={-1} className="mt-1 font-semibold text-night outline-none">
              C’est enregistré.
            </p>
          )}
          {canEdit && (
            <button
              ref={isCancelled ? focus : undefined}
              type="button"
              onClick={() => {
                change.reset()
                setIsCancelled(false)
                setIsOpen(true)
              }}
              className="py-[0.625em] font-semibold text-night underline underline-offset-4"
            >
              {isPlanned ? 'Modifier' : 'Prévoir'}{' '}
              <span className="sr-only">le repas du {formatDay(date)}</span>
            </button>
          )}
        </>
      )}
    </li>
  )
}

type MealFormProps = {
  meal?: Meal
  members: Member[]
  userId: string
  isSaving: boolean
  hasFailed: boolean
  onSave: (before: MealFields, after: MealFields) => void
  onCancel: () => void
}

function MealForm({ meal, members, userId, isSaving, hasFailed, onSave, onCancel }: MealFormProps) {
  const id = useId()
  // Le planning peut être relu pendant la saisie : on compare avec ce qui était affiché à l'ouverture.
  const [before] = useState<MealFields>({ cook_id: meal?.cook_id ?? null, menu: meal?.menu ?? null })

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const read = (name: string) => (data.get(name) as string).trim() || null
    onSave(before, { cook_id: read('cook'), menu: read('menu') })
  }

  return (
    <form onSubmit={send} className="mt-3">
      <label htmlFor={`${id}-cook`} className="block font-semibold text-night">
        Qui cuisine&nbsp;?
      </label>
      <select
        ref={focus}
        id={`${id}-cook`}
        name="cook"
        defaultValue={before.cook_id ?? ''}
        className={fieldStyle}
      >
        <option value="">Pas encore décidé</option>
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.firstName}
            {member.id === userId && ' (moi)'}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-menu`} className="mt-4 block font-semibold text-night">
        Menu
      </label>
      <textarea
        id={`${id}-menu`}
        name="menu"
        rows={2}
        maxLength={MAX_MENU_LENGTH}
        defaultValue={before.menu ?? ''}
        className={fieldStyle}
      />
      <div role="alert">
        {hasFailed && !isSaving && (
          <p className="mt-4 font-semibold text-night">
            L’enregistrement n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
        <button
          type="submit"
          aria-disabled={isSaving}
          className="rounded-lg bg-night px-[min(1.25rem,5vw)] py-3 font-semibold text-white outline-night"
        >
          {isSaving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        {!isSaving && (
          <button
            type="button"
            onClick={onCancel}
            className="py-[0.625em] font-semibold text-night underline underline-offset-4"
          >
            Annuler
          </button>
        )}
      </div>
    </form>
  )
}

/** À quoi sert le planning, et qui le voit. */
export function IftarIntro() {
  return <p>Qui cuisine, et quoi, jour par jour. Toute la famille voit le même planning.</p>
}
