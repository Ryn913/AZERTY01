import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { readRequiredText } from '../../lib/requiredText'
import type { GoalFields } from './goals'
import { UNITS } from './units'

/** Mêmes limites que dans la base. */
const MAX_TITLE_LENGTH = 100
const MAX_TARGET = 100_000

const fieldStyle = 'mt-2 block w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night'

type GoalFormProps = {
  /** Valeurs de départ. */
  fields: GoalFields
  /** Changer l'unité d'un objectif commencé fausserait son avancée. */
  canChangeUnit?: boolean
  maxTarget?: number
  submitLabel: string
  isSaving: boolean
  hasFailed: boolean
  /** Pourquoi l'enregistrement a échoué, si ce n'est pas le réseau. */
  failure?: string
  onSave: (fields: GoalFields) => void
}

export function GoalForm(props: GoalFormProps) {
  const { fields, canChangeUnit, maxTarget = MAX_TARGET, submitLabel, isSaving, hasFailed, failure, onSave } = props
  const [unit, setUnit] = useState(fields.type)
  const [start, setStart] = useState(fields.start_date)

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = readRequiredText(event.currentTarget, 'title')
    if (!title || isSaving) return
    const data = new FormData(event.currentTarget)
    onSave({
      type: unit,
      title,
      target: Number(data.get('target')),
      start_date: start,
      end_date: data.get('end') as string,
    })
  }

  return (
    <form onSubmit={send}>
      <Field label="Nom de l’objectif">
        {(id) => (
          <input
            id={id}
            name="title"
            type="text"
            required
            maxLength={MAX_TITLE_LENGTH}
            autoComplete="off"
            defaultValue={fields.title}
            className={fieldStyle}
          />
        )}
      </Field>
      {canChangeUnit && (
        <Field label="Compter en">
          {(id) => (
            <select id={id} value={unit} onChange={(event) => setUnit(event.target.value)} className={fieldStyle}>
              {UNITS.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label={`Nombre de ${unit} à lire`} help={unit === 'pages' && 'Il dépend de l’édition du livre.'}>
        {(id) => (
          <input
            // Le nombre proposé ne vaut que pour l'unité de départ.
            key={unit}
            id={id}
            name="target"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={maxTarget}
            defaultValue={unit === fields.type ? fields.target : ''}
            aria-describedby={unit === 'pages' ? `${id}-help` : undefined}
            className={fieldStyle}
          />
        )}
      </Field>
      <Field label="Premier jour">
        {(id) => (
          <input
            id={id}
            type="date"
            required
            value={start}
            onChange={(event) => setStart(event.target.value)}
            className={fieldStyle}
          />
        )}
      </Field>
      <Field label="Dernier jour">
        {(id) => (
          <input
            id={id}
            name="end"
            type="date"
            required
            min={start}
            defaultValue={fields.end_date}
            className={fieldStyle}
          />
        )}
      </Field>
      <div role="alert">
        {hasFailed && !isSaving && (
          <p className="mt-4 font-semibold text-night">
            {failure ??
              'L’enregistrement n’est pas confirmé. Vérifier la connexion Internet, puis réessayer.'}
          </p>
        )}
      </div>
      <button
        type="submit"
        aria-disabled={isSaving}
        className="mt-5 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
      >
        {isSaving ? 'Enregistrement…' : submitLabel}
      </button>
    </form>
  )
}

type FieldProps = { label: string; help?: ReactNode; children: (id: string) => ReactNode }

function Field({ label, help, children }: FieldProps) {
  const id = useId()
  return (
    <div className="mt-4">
      <label htmlFor={id} className="block font-semibold text-night">
        {label}
      </label>
      {help && (
        <p id={`${id}-help`} className="mt-1 text-base">
          {help}
        </p>
      )}
      {children(id)}
    </div>
  )
}
