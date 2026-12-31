import { describe, expect, test } from 'vitest'
import { fit, wrap, type Block } from './cardLayout'

/** Mesure simple : chaque lettre a la même largeur. */
const letters = (text: string) => text.length
const measure = (text: string, size: number) => text.length * size

const block = (text: string): Block => ({ text, size: 10, lineHeight: 1.5, gap: 5 })

describe('retour à la ligne', () => {
  test('coupe entre les mots, sans rien perdre', () => {
    const text = 'EXEMPLE de texte assez long pour prendre plusieurs lignes'
    const lines = wrap(text, 16, letters)
    expect(lines).toEqual(['EXEMPLE de texte', 'assez long pour', 'prendre', 'plusieurs lignes'])
    expect(lines.join(' ')).toBe(text)
  })

  test('garde les retours à la ligne du texte', () => {
    expect(wrap('EXEMPLE un\r\n\r\ndeux\ntrois', 50, letters)).toEqual(['EXEMPLE un', 'deux', 'trois'])
  })

  test.each([
    ['les guillemets et la ponctuation', 'EXEMPLE : « mot », (« mot » ; fin !', ['EXEMPLE :', '« mot »,', '(« mot » ;', 'fin !']],
    // Texte fictif avec un signe de pause du Coran, écrit entre deux espaces.
    ['un signe de pause', 'نص ۖ تجريبي', ['نص ۖ', 'تجريبي']],
  ])('ne laisse pas seuls : %s', (_name, text, lines) => {
    expect(wrap(text, 1, letters)).toEqual(lines)
  })
})

describe('taille du texte', () => {
  const words = (count: number) => Array(count).fill('EXEMPLE').join(' ')

  test('écrit plus gros un texte court et plus petit un texte long', () => {
    const short = fit([block('EXEMPLE')], 400, 200, measure)
    const long = fit([block(words(30))], 400, 90, measure)
    expect(short?.lines[0]?.size).toBeGreaterThan(10)
    expect(long?.lines[0]?.size).toBeLessThan(10)
    expect(long?.lines.map(({ text }) => text).join(' ')).toBe(words(30))
  })

  test('garde l’ordre des blocs et reste dans la place donnée', () => {
    const layout = fit([block(words(6)), block('source')], 400, 200, measure)
    expect(layout?.lines.at(-1)).toMatchObject({ text: 'source', block: 1 })
    expect(layout?.height).toBeLessThanOrEqual(200)
    const positions = layout?.lines.map(({ y }) => y) ?? []
    expect(positions).toEqual(positions.toSorted((a, b) => a - b))
  })

  test('refuse un texte trop long au lieu de le couper', () => {
    expect(fit([block(words(500))], 400, 200, measure)).toBeNull()
    expect(fit([block('M'.repeat(80))], 400, 200, measure)).toBeNull()
  })
})
