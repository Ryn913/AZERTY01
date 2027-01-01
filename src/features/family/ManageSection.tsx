import { useId, useState, type ReactNode } from 'react'
import type { FamilyChange, Member } from './family'

type ManageSectionProps = {
  isOwner: boolean
  /** Les membres, sans la personne connectée. */
  others: Member[]
  /** Le changement en cours, ou celui qui vient d'échouer. */
  pending?: FamilyChange['type']
  failed?: FamilyChange['type']
  onChange: (change: FamilyChange) => void
}

/** Quitter le groupe. Pour le propriétaire : retirer un membre, donner le groupe ou le supprimer. */
export function ManageSection({ isOwner, others, pending, failed, onChange }: ManageSectionProps) {
  const state = (type: FamilyChange['type']) => ({ isPending: pending === type, hasFailed: failed === type })

  if (!isOwner) {
    return (
      <section className="mt-8">
        <Confirm
          title="Quitter le groupe"
          button="Quitter le groupe"
          {...state('leave')}
          onConfirm={() => onChange({ type: 'leave' })}
        >
          <p>
            Le groupe et ce qu’il contient ne seront plus visibles avec ce compte. Pour revenir, il faudra un
            lien d’invitation.
          </p>
          <p className="mt-3">
            Dans l’objectif commun, les parts déjà lues restent, sans nom. Les autres redeviennent libres.
          </p>
        </Confirm>
      </section>
    )
  }

  return (
    <section className="mt-8">
      <h3 className="text-lg font-bold text-night">Gérer le groupe</h3>
      <p className="mt-1">
        {others.length > 0
          ? 'Pour quitter le groupe, il faut d’abord le donner à un autre membre, ou le supprimer.'
          : 'Pour quitter le groupe, il faut le supprimer.'}
      </p>
      {others.length > 0 && (
        <>
          <ChooseMember
            title="Retirer un membre"
            verb="Retirer"
            members={others}
            {...state('remove')}
            onConfirm={(member) => onChange({ type: 'remove', member })}
          >
            <p>
              Cette personne ne verra plus rien du groupe. Les liens d’invitation déjà envoyés seront annulés,
              pour qu’elle ne puisse pas revenir avec.
            </p>
          </ChooseMember>
          <ChooseMember
            title="Donner le groupe à un autre membre"
            verb="Donner le groupe à"
            members={others}
            {...state('transfer')}
            onConfirm={(member) => onChange({ type: 'transfer', member })}
          >
            <p>
              Cette personne deviendra propriétaire. Elle seule pourra inviter, retirer un membre ou supprimer
              le groupe.
            </p>
          </ChooseMember>
        </>
      )}
      <Confirm
        title="Supprimer le groupe"
        button="Supprimer définitivement"
        {...state('delete')}
        onConfirm={() => onChange({ type: 'delete' })}
      >
        <p>
          Le groupe et tout ce qu’il contient seront effacés
          {others.length > 0 && ' pour tous les membres'}. Il ne sera pas possible de les retrouver.
        </p>
      </Confirm>
    </section>
  )
}

type ActionProps = {
  title: string
  isPending: boolean
  hasFailed: boolean
  children: ReactNode
}

/** Un changement important : il faut ouvrir, lire, puis confirmer. */
function Confirm(props: ActionProps & { button: string; onConfirm: () => void }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer py-3 font-semibold text-night">{props.title}</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          props.onConfirm()
        }}
      >
        {props.children}
        <div role="alert">
          {props.hasFailed && (
            <p className="mt-3 font-semibold text-night">
              Le changement n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.
            </p>
          )}
        </div>
        <button
          type="submit"
          aria-disabled={props.isPending}
          className="mt-3 mb-4 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night"
        >
          {props.isPending ? 'Enregistrement…' : props.button}
        </button>
      </form>
    </details>
  )
}

type ChooseMemberProps = ActionProps & {
  verb: string
  members: Member[]
  onConfirm: (member: Member) => void
}

/** Le même, avec une personne à choisir. Le bouton redit son prénom. */
function ChooseMember({ verb, members, onConfirm, children, ...action }: ChooseMemberProps) {
  const name = useId()
  const [chosenId, setChosenId] = useState<string>()
  const chosen = members.find((member) => member.id === chosenId)

  return (
    <Confirm
      {...action}
      button={chosen ? `${verb} ${chosen.firstName}` : 'Continuer'}
      onConfirm={() => {
        if (chosen) onConfirm(chosen)
      }}
    >
      {children}
      <fieldset className="mt-3">
        <legend className="font-semibold text-night">Choisir une personne</legend>
        {members.map((member) => (
          <label key={member.id} className="flex items-center gap-2 py-2">
            <input
              type="radio"
              name={name}
              required
              checked={member.id === chosenId}
              onChange={() => setChosenId(member.id)}
              className="size-5 shrink-0 accent-night"
            />
            {member.firstName}
          </label>
        ))}
      </fieldset>
    </Confirm>
  )
}
