export type Block = {
  text: string
  /** Taille normale des lettres, en pixels. */
  size: number
  lineHeight: number
  /** Espace au-dessus, en pixels. */
  gap: number
}

export type PlacedLine = {
  text: string
  /** Rang du bloc d'où vient la ligne. */
  block: number
  size: number
  /** Milieu de la ligne, depuis le haut de l'ensemble. */
  y: number
}

/** Donne la largeur d'un texte à une taille donnée. */
export type Measure = (text: string, size: number) => number

// Un signe isolé reste avec son mot : « », ponctuation française et signes de pause du Coran.
const WORD = /(?:[^ ]*« )?[^ ]+(?: [\u06D6-\u06ED:;!?»][^ ]*)*/g

/** Coupe un texte en lignes, entre les mots. Les retours à la ligne du texte sont gardés. */
export function wrap(text: string, maxWidth: number, width: (text: string) => number) {
  return text
    .split(/\r?\n/)
    .filter((paragraph) => paragraph.trim())
    .flatMap((paragraph) => {
      const lines: string[] = []
      for (const word of paragraph.match(WORD) ?? []) {
        const longer = `${lines.at(-1)} ${word}`
        if (lines.length && width(longer) <= maxWidth) lines[lines.length - 1] = longer
        else lines.push(word)
      }
      return lines
    })
}

const MAX_SCALE = 1.3
const MIN_SCALE = 0.7

/**
 * Place les blocs l'un sous l'autre, avec les plus grandes lettres possibles.
 * Donne `null` si le texte reste trop long en petit : il n'est jamais coupé.
 */
export function fit(blocks: Block[], maxWidth: number, maxHeight: number, measure: Measure) {
  for (let scale = MAX_SCALE; scale >= MIN_SCALE; scale -= 0.02) {
    const lines: PlacedLine[] = []
    let height = 0
    blocks.forEach(({ text, size, lineHeight, gap }, block) => {
      const scaled = size * scale
      if (block > 0) height += gap * scale
      for (const line of wrap(text, maxWidth, (part) => measure(part, scaled))) {
        lines.push({ text: line, block, size: scaled, y: height + (scaled * lineHeight) / 2 })
        height += scaled * lineHeight
      }
    })
    const isWideEnough = lines.every(({ text, size }) => measure(text, size) <= maxWidth)
    if (isWideEnough && height <= maxHeight) return { lines, height }
  }
  return null
}
