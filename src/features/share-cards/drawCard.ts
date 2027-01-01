// Seulement les fichiers utiles : le navigateur charge ceux dont le texte a besoin.
import '@fontsource/amiri/arabic-400.css'
import '@fontsource/amiri/latin-400.css'
import '@fontsource/amiri/latin-ext-400.css'
import { fit, type Block } from './cardLayout'

export type CardText = {
  /** Texte arabe, écrit en premier. */
  arabic?: string
  french: string
  /** Toujours visible : référence du verset, ou source et degré du hadith. */
  source: string
}

/** Modèle provisoire, en attendant la carte « Créer les modèles de cartes ». Tailles en pixels. */
export const FORMATS = {
  // En haut et en bas, Instagram et WhatsApp posent leurs boutons sur la story.
  story: { width: 1080, height: 1920, top: 240, sun: 260, footer: 170, nameSize: 44, linkSize: 32 },
  square: { width: 1080, height: 1080, top: 70, sun: 155, footer: 110, nameSize: 32, linkSize: 27 },
}

export type Format = keyof typeof FORMATS

export type Signature = {
  /** Adresse de l'application, écrite en petit. */
  link: string
  /** Seulement si la personne l'a écrit. */
  firstName?: string
}

/** Le texte ne tient pas dans ce format, même en petit. */
export class TextTooLongError extends Error {}

const SIDE = 90
const FONT = 'Amiri'

const color = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`)

/** Dessine l'image sur l'appareil. Rien n'est envoyé sur Internet. */
export async function drawCard(
  { arabic, french, source }: CardText,
  format: Format,
  { link, firstName }: Signature,
): Promise<Blob> {
  const { width, height, top, sun, footer, nameSize, linkSize } = FORMATS[format]
  const sharedBy = firstName ? `Partagé par ${firstName}` : ''
  const blocks: (Block & { color: string; direction: 'rtl' | 'ltr' })[] = [
    { text: french, size: 50, lineHeight: 1.4, gap: 44, color: 'mist', direction: 'ltr' },
    { text: source, size: 40, lineHeight: 1.4, gap: 36, color: 'saffron', direction: 'ltr' },
  ]
  if (arabic) {
    blocks.unshift({ text: arabic, size: 78, lineHeight: 2.1, gap: 0, color: 'mist', direction: 'rtl' })
  }

  // Sans cela, la première image serait dessinée avec une autre police.
  const texts = [...blocks.map(({ text }) => text), sharedBy]
  await Promise.all(texts.map((text) => document.fonts.load(`50px ${FONT}`, text)))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Dessin impossible sur cet appareil')
  const setSize = (size: number) => (context.font = `${size}px ${FONT}, serif`)

  const horizon = height - footer
  const available = horizon - sun - top - 45
  const layout = fit(blocks, width - 2 * SIDE, available, (text, size) => {
    setSize(size)
    return context.measureText(text).width
  })
  if (!layout) throw new TextTooLongError()

  context.fillStyle = color('night')
  context.fillRect(0, 0, width, height)

  // Un soleil qui se couche à l'horizon, comme dans la barre de navigation : l'heure de l'iftar.
  context.fillStyle = color('saffron')
  context.beginPath()
  context.arc(width / 2, horizon, sun, Math.PI, 0)
  context.fill()

  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const start = top + (available - layout.height) / 2
  for (const { text, block, size, y } of layout.lines) {
    context.fillStyle = color(blocks[block]?.color ?? 'mist')
    context.direction = blocks[block]?.direction ?? 'ltr'
    setSize(size)
    context.fillText(text, width / 2, start + y)
  }

  context.direction = 'ltr'
  /** Une seule ligne, plus petite si elle est trop large. */
  const write = (text: string, size: number, y: number) => {
    setSize(size)
    setSize(size * Math.min(1, (width - 2 * SIDE) / context.measureText(text).width))
    context.fillText(text, width / 2, y)
  }
  context.fillStyle = color('night')
  write('Ramadan en famille', nameSize, horizon - sun * 0.35)
  context.fillStyle = color('moon')
  if (sharedBy) write(sharedBy, linkSize * 1.25, horizon + footer * 0.32)
  write(link, linkSize, horizon + footer * (sharedBy ? 0.68 : 0.5))

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image vide'))), 'image/png'),
  )
}
