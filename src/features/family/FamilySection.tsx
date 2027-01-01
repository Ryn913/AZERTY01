import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { RetryMessage } from '../../components/RetryMessage'
import { PERSONAL_DATA } from '../../lib/queryClient'
import { readRequiredText } from '../../lib/requiredText'
import type { Family, FamilyChange } from './family'
import { InviteSection } from './InviteSection'
import { ManageSection } from './ManageSection'

/** Mêmes limites que dans la base. */
const MAX_MEMBERS = 6
const MAX_NAME_LENGTH = 50

const focus = (element: HTMLElement | null) => element?.focus()

type FamilySectionProps = {
  userId: string
  /** Ce que les autres fonctionnalités ajoutent au groupe. */
  children?: (familyId: string, isOwner: boolean) => ReactNode
}

/** Le groupe de la personne connectée, ou de quoi en créer un. */
export function FamilySection({ userId, children }: FamilySectionProps) {
  const queryClient = useQueryClient()
  const queryKey = [PERSONAL_DATA, userId, 'family']
  /** Le dernier changement réussi. Son numéro remet à zéro les parties « Invitation » et « Gérer ». */
  const [lastChange, setLastChange] = useState<{ change: FamilyChange; number: number }>()

  const { data: family, isError, errorUpdateCount, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await import('./family')).readFamily(),
    // Un proche a pu rejoindre le groupe depuis.
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: true,
  })
  const create = useMutation({
    mutationKey: queryKey,
    mutationFn: async (name: string) => (await import('./family')).createFamily(name),
    networkMode: 'always',
    onSuccess: async (created) => {
      // Une lecture commencée avant la création dirait encore « pas de groupe ».
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<Family>(queryKey, created)
      change.reset()
      setLastChange(undefined)
    },
    // Le groupe existe peut-être quand même, ou l'accord a été retiré sur un autre appareil.
    onError: () => refreshAll(),
  })
  const change = useMutation({
    mutationKey: queryKey,
    mutationFn: async ({ family, change }: { family: Family; change: FamilyChange }) =>
      (await import('./family')).changeFamily(family, change),
    networkMode: 'always',
    onSuccess: async (changed, { change }) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<Family | null>(queryKey, changed)
      create.reset()
      setLastChange((last) => ({ change, number: (last?.number ?? 0) + 1 }))
      // Les liens d'invitation ont pu être annulés.
      void refreshAll()
    },
    // C'est peut-être fait quand même, ou le groupe a changé sur un autre appareil.
    onError: () => refreshAll(),
  })
  const refreshAll = () => queryClient.invalidateQueries({ queryKey: [PERSONAL_DATA, userId] })
  // `isPending` change un peu trop tard pour arrêter un double clic rapide.
  const isFree = () => queryClient.isMutating({ mutationKey: queryKey }) === 0
  const success = lastChange && (
    <p
      key={`message-${lastChange.number}`}
      ref={focus}
      tabIndex={-1}
      className="mb-4 font-semibold wrap-anywhere text-night outline-none"
    >
      {successMessage(lastChange.change)}
    </p>
  )

  if (family === undefined) {
    return errorUpdateCount > 0 ? (
      <RetryMessage
        title="Impossible de lire le groupe pour le moment."
        isRetrying={isFetching}
        onRetry={refetch}
      />
    ) : (
      <p>Chargement…</p>
    )
  }

  if (family === null) {
    const hasLeft = lastChange?.change.type === 'leave' || lastChange?.change.type === 'delete'
    return (
      <>
        {hasLeft
          ? success
          : change.isError && (
              <p className="mb-4 font-semibold text-night">Ce compte n’a plus de groupe.</p>
            )}
        <CreateForm
          isSaving={create.isPending}
          hasFailed={create.isError}
          onCreate={(name) => {
            if (isFree()) create.mutate(name)
          }}
        />
      </>
    )
  }

  const owner = family.members.find((member) => member.isOwner)
  const isOwner = owner?.id === userId
  const isFull = family.members.length >= MAX_MEMBERS
  return (
    <div className="wrap-anywhere">
      {create.data && (
        <p ref={focus} tabIndex={-1} className="mb-4 font-semibold text-night outline-none">
          {create.data.name === create.variables
            ? 'Le groupe est créé.'
            : 'Ce compte a déjà un groupe. Le voici.'}
        </p>
      )}
      {success}
      <h2 className="text-xl font-bold text-night">{family.name}</h2>
      <Seats taken={family.members.length} />
      <ul className="mt-6 divide-y divide-moon border-y border-moon">
        {family.members.map((member) => (
          <li key={member.id} className="py-4">
            <span className="font-semibold text-night">{member.firstName}</span>
            {member.id === userId && ' (moi)'}
            {member.isOwner && <span className="block text-base">Propriétaire du groupe</span>}
          </li>
        ))}
      </ul>
      {isError && (
        <p className="mt-4">
          Cette liste n’a pas pu être mise à jour. Vérifier la connexion Internet.
        </p>
      )}
      {isOwner ? (
        <InviteSection key={`invite-${lastChange?.number}`} userId={userId} family={family} isFull={isFull} />
      ) : (
        owner && !isFull && <p className="mt-4">Pour inviter un proche, demander à {owner.firstName}.</p>
      )}
      {children?.(family.id, isOwner)}
      <ManageSection
        key={`manage-${lastChange?.number}`}
        isOwner={isOwner}
        others={family.members.filter((member) => member.id !== userId)}
        pending={change.isPending ? change.variables.change.type : undefined}
        failed={change.isError ? change.variables.change.type : undefined}
        onChange={(request) => {
          if (isFree()) change.mutate({ family, change: request })
        }}
      />
    </div>
  )
}

function successMessage(change: FamilyChange) {
  switch (change.type) {
    case 'leave':
      return 'Le départ est enregistré. Le groupe n’est plus visible avec ce compte.'
    case 'delete':
      return 'Le groupe est supprimé.'
    case 'remove':
      return `${change.member.firstName} ne fait plus partie du groupe.`
    case 'transfer':
      return `${change.member.firstName} est maintenant propriétaire du groupe.`
  }
}

/** À quoi sert un groupe. */
export function FamilyIntro() {
  return (
    <p>
      Un groupe réunit jusqu’à {MAX_MEMBERS} proches, même dans des villes différentes. Ce qu’il contient
      reste entre eux.
    </p>
  )
}

/** Une place par demi-soleil, pleine ou vide. Le texte dit la même chose. */
function Seats({ taken }: { taken: number }) {
  const free = MAX_MEMBERS - taken
  return (
    <>
      <div aria-hidden="true" className="mt-4 flex gap-2">
        {Array.from({ length: MAX_MEMBERS }, (_, seat) => (
          <span
            key={seat}
            className={`h-[20px] w-[40px] rounded-t-full border-2 border-night ${seat < taken ? 'bg-saffron' : ''}`}
          />
        ))}
      </div>
      <p className="mt-3">
        {free > 0
          ? `Il reste ${free} ${free > 1 ? 'places' : 'place'} sur ${MAX_MEMBERS}.`
          : `Le groupe est complet, avec ${MAX_MEMBERS} membres.`}
      </p>
    </>
  )
}

type CreateFormProps = {
  isSaving: boolean
  hasFailed: boolean
  onCreate: (name: string) => void
}

function CreateForm({ isSaving, hasFailed, onCreate }: CreateFormProps) {
  const id = useId()

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = readRequiredText(event.currentTarget, 'familyName')
    if (name) onCreate(name)
  }

  return (
    <>
      <FamilyIntro />
      <p className="mt-4">
        Un proche a déjà un groupe&nbsp;? Lui demander un lien d’invitation, car chaque personne a un seul
        groupe.
      </p>
      <form onSubmit={send} className="mt-8 border-t border-moon pt-8">
        <h2 className="text-xl font-bold text-night">Créer un groupe</h2>
        <label htmlFor={id} className="mt-4 block font-semibold text-night">
          Nom du groupe
        </label>
        <p id={`${id}-help`} className="mt-1 text-base">
          Par exemple, un nom de famille ou de ville. Seuls les membres et les personnes invitées le voient.
        </p>
        <input
          id={id}
          name="familyName"
          type="text"
          required
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          aria-describedby={`${id}-help`}
          className="mt-3 block w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night"
        />
        <div role="alert">
          {hasFailed && !isSaving && (
            <p className="mt-4 font-semibold text-night">
              La création du groupe n’est pas confirmée. Vérifier la connexion Internet, puis réessayer.
            </p>
          )}
        </div>
        <button
          type="submit"
          aria-disabled={isSaving}
          className="mt-5 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
        >
          {isSaving ? 'Création…' : 'Créer le groupe'}
        </button>
      </form>
    </>
  )
}
