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
  story: { width: 1080, height: 1920, top: 240, sun: 300, nameSize: 46 },
  square: { width: 1080, height: 1080, top: 80, sun: 170, nameSize: 34 },
}

export type Format = keyof typeof FORMATS

/** Le texte ne tient pas dans ce format, même en petit. */
export class TextTooLongError extends Error {}

const SIDE = 90
const FONT = 'Amiri'

const color = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`)

/** Dessine l'image sur l'appareil. Rien n'est envoyé sur Internet. */
export async function drawCard({ arabic, french, source }: CardText, format: Format): Promise<Blob> {
  const { width, height, top, sun, nameSize } = FORMATS[format]
  const blocks: (Block & { color: string; direction: 'rtl' | 'ltr' })[] = [
    { text: french, size: 50, lineHeight: 1.4, gap: 44, color: 'mist', direction: 'ltr' },
    { text: source, size: 40, lineHeight: 1.4, gap: 36, color: 'saffron', direction: 'ltr' },
  ]
  if (arabic) {
    blocks.unshift({ text: arabic, size: 78, lineHeight: 2.1, gap: 0, color: 'mist', direction: 'rtl' })
  }

  // Sans cela, la première image serait dessinée avec une autre police.
  await Promise.all(blocks.map(({ text }) => document.fonts.load(`50px ${FONT}`, text)))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Dessin impossible sur cet appareil')
  const setSize = (size: number) => (context.font = `${size}px ${FONT}, serif`)

  const available = height - top - sun - 60
  const layout = fit(blocks, width - 2 * SIDE, available, (text, size) => {
    setSize(size)
    return context.measureText(text).width
  })
  if (!layout) throw new TextTooLongError()

  context.fillStyle = color('night')
  context.fillRect(0, 0, width, height)

  // Un soleil qui se couche, comme dans la barre de navigation : l'heure de l'iftar.
  context.fillStyle = color('saffron')
  context.beginPath()
  context.arc(width / 2, height, sun, Math.PI, 0)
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

  context.fillStyle = color('night')
  context.direction = 'ltr'
  setSize(nameSize)
  context.fillText('Ramadan en famille', width / 2, height - sun * 0.35)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image vide'))), 'image/png'),
  )
}
