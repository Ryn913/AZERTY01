import { useEffect, useId, useState } from 'react'
import type { CardText, Format } from './drawCard'

const FORMAT_LABELS: Record<Format, string> = { story: 'Story', square: 'Carré' }

type CardImageProps = {
  text: CardText
  format: Format
  name: string
}

function CardImage({ text, format, name }: CardImageProps) {
  const [result, setResult] = useState<{ url: string } | { error: string } | null>(null)
  const { arabic, french, source } = text

  useEffect(() => {
    let isCurrent = true
    let url = ''
    const draw = async () => {
      // Chargé à part, avec la police arabe : seulement si on crée une image.
      const { drawCard, TextTooLongError } = await import('./drawCard')
      try {
        const image = await drawCard({ arabic, french, source }, format)
        if (!isCurrent) return
        url = URL.createObjectURL(image)
        setResult({ url })
      } catch (error) {
        if (!(error instanceof TextTooLongError)) throw error
        if (isCurrent) setResult({ error: `Ce texte est trop long pour le format « ${FORMAT_LABELS[format]} ».` })
      }
    }
    draw().catch(() => {
      if (isCurrent) setResult({ error: 'L’image n’a pas pu être créée. Fermer l’application, la rouvrir, puis réessayer.' })
    })
    return () => {
      isCurrent = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [arabic, french, source, format])

  return (
    <>
      <p role="status" className="mt-4">
        {!result && 'Création de l’image…'}
        {result && 'error' in result && result.error}
      </p>
      {result && 'url' in result && (
        <img
          src={result.url}
          alt={`Image à partager : ${name}, avec sa source`}
          className={`w-full rounded-lg ${format === 'story' ? 'max-w-64' : 'max-w-80'}`}
        />
      )}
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
      {isOpen && text && <CardImage key={`${name} ${format}`} text={text} format={format} name={name} />}
    </details>
  )
}
