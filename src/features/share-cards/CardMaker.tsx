import { useEffect, useId, useState } from 'react'
import { downloadFile, isInstalledOnIphone, share } from '../../lib/sendFile'
import type { CardText, Format } from './drawCard'

const FORMAT_LABELS: Record<Format, string> = { story: 'Story', square: 'Carré' }

type CardImageProps = {
  text: CardText
  format: Format
  name: string
  firstName: string
}

type Result = { file: File; url: string; firstName: string } | { error: string }

function CardImage({ text, format, name, firstName }: CardImageProps) {
  const [result, setResult] = useState<Result | null>(null)
  const [message, setMessage] = useState('')
  const { arabic, french, source } = text
  const image = result && 'url' in result ? result : null
  const url = image?.url

  useEffect(() => {
    let isCurrent = true
    const draw = async () => {
      // Chargé à part, avec la police arabe : seulement si on crée une image.
      const { drawCard, TextTooLongError } = await import('./drawCard')
      try {
        const signature = { link: location.host, firstName }
        const blob = await drawCard({ arabic, french, source }, format, signature)
        if (!isCurrent) return
        const file = new File([blob], `ramadan-${name.toLowerCase()}.png`, { type: blob.type })
        setResult({ file, url: URL.createObjectURL(blob), firstName })
        setMessage('')
      } catch (error) {
        if (!(error instanceof TextTooLongError)) throw error
        if (isCurrent) setResult({ error: `Ce texte est trop long pour le format « ${FORMAT_LABELS[format]} ».` })
      }
    }
    const start = () =>
      draw().catch(() => {
        if (isCurrent) setResult({ error: 'L’image n’a pas pu être créée. Fermer l’application, la rouvrir, puis réessayer.' })
      })
    // Attend la fin de la frappe du prénom.
    const timer = setTimeout(() => void start(), firstName ? 300 : 0)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [arabic, french, source, format, name, firstName])

  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url)
  }, [url])

  const canShare = Boolean(image && navigator.canShare?.({ files: [image.file] }))

  // Le menu de partage doit s'ouvrir juste après l'appui : l'image est déjà prête.
  const send = async (file: File) => {
    setMessage('')
    if (canShare && (await share({ files: [file] }))) return
    if (isInstalledOnIphone()) {
      setMessage('L’image n’a pas pu être partagée. Réessayer, ou ouvrir l’application dans Safari.')
      return
    }
    downloadFile(file)
    setMessage('Image téléchargée. Si elle est introuvable, appuyer longtemps sur l’image pour l’enregistrer.')
  }

  return (
    <>
      <p role="status" className="mt-4">
        {!result && 'Création de l’image…'}
        {result && 'error' in result && result.error}
      </p>
      {image && (
        <>
          <img
            src={image.url}
            alt={`Image à partager : ${name}, avec sa source`}
            className={`w-full rounded-lg ${format === 'story' ? 'max-w-64' : 'max-w-80'}`}
          />
          <button
            type="button"
            // Le prénom vient de changer : attendre la nouvelle image.
            disabled={image.firstName !== firstName}
            onClick={() => void send(image.file)}
            className="mt-4 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night"
          >
            {canShare ? 'Partager l’image' : 'Télécharger l’image'}
          </button>
        </>
      )}
      <div aria-live="polite">
        {message && <p className="mt-3 rounded-lg bg-night px-4 py-3 text-base text-white">{message}</p>}
      </div>
    </>
  )
}

type ChoiceProps<T extends string> = {
  legend: string
  options: [T, string][]
  value: T
  onChange: (value: T) => void
}

function Choice<T extends string>({ legend, options, value, onChange }: ChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset className="mt-4">
      <legend className="font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-x-6">
        {options.map(([option, label]) => (
          <label key={option} className="flex items-center gap-2 py-2">
            <input
              type="radio"
              name={name}
              checked={option === value}
              onChange={() => onChange(option)}
              className="size-5 accent-night"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Transforme un des textes du jour en image, sur l'appareil. */
export function CardMaker({ texts }: { texts: Record<string, CardText> }) {
  const names = Object.keys(texts)
  const [isOpen, setIsOpen] = useState(false)
  const [name, setName] = useState(names[0] ?? '')
  const [format, setFormat] = useState<Format>('story')
  // Toujours vide au départ, et jamais enregistré : ni lu dans le compte, ni gardé sur l'appareil.
  const [firstName, setFirstName] = useState('')
  const firstNameId = useId()
  const text = texts[name]

  return (
    <details className="mt-6 text-night" onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer py-3 font-semibold">Créer une image à partager</summary>
      <Choice legend="Texte" options={names.map((key) => [key, key])} value={name} onChange={setName} />
      <Choice
        legend="Format"
        options={Object.entries(FORMAT_LABELS) as [Format, string][]}
        value={format}
        onChange={setFormat}
      />
      <label htmlFor={firstNameId} className="mt-4 block font-semibold">
        Prénom (facultatif)
      </label>
      <input
        id={firstNameId}
        type="text"
        value={firstName}
        onChange={(event) => setFirstName(event.target.value)}
        maxLength={30}
        autoComplete="off"
        aria-describedby={`${firstNameId}-help`}
        className="mt-2 block w-full rounded-lg border-2 border-slate bg-white px-4 py-3 text-night"
      />
      <p id={`${firstNameId}-help`} className="mt-1 text-base">
        Écrit en bas de l’image, et jamais enregistré.
      </p>
      {isOpen && text && (
        <CardImage
          key={`${name} ${format}`}
          text={text}
          format={format}
          name={name}
          firstName={firstName.trim()}
        />
      )}
    </details>
  )
}
