import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CardMaker } from './CardMaker'

const { drawCard, TextTooLongError } = vi.hoisted(() => ({
  drawCard: vi.fn<(text: object, format: string) => Promise<Blob>>(),
  TextTooLongError: class extends Error {},
}))
vi.mock('./drawCard', () => ({ drawCard, TextTooLongError }))

// Textes fictifs : aucun vrai verset ni hadith dans le dépôt public.
const texts = {
  Verset: { arabic: 'هذا نص تجريبي', french: 'EXEMPLE traduction', source: 'EXEMPLE référence' },
  Hadith: { french: 'EXEMPLE hadith', source: 'EXEMPLE source' },
}

beforeEach(() => {
  drawCard.mockReset().mockImplementation((_text, format) => Promise.resolve(new Blob([format])))
  let count = 0
  URL.createObjectURL = vi.fn(() => `blob:image-${++count}`)
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

function open() {
  render(<CardMaker texts={texts} />)
  fireEvent.click(screen.getByText('Créer une image à partager'))
}

test('ne dessine rien avant l’ouverture', () => {
  render(<CardMaker texts={texts} />)
  expect(drawCard).not.toHaveBeenCalled()
})

test('dessine le verset en story, puis le hadith en carré', async () => {
  open()
  const verse = await screen.findByRole('img', { name: 'Image à partager : Verset, avec sa source' })
  expect(verse.getAttribute('src')).toBe('blob:image-1')
  expect(drawCard).toHaveBeenLastCalledWith(texts.Verset, 'story')

  fireEvent.click(screen.getByLabelText('Hadith'))
  fireEvent.click(screen.getByLabelText('Carré'))
  await screen.findByRole('img', { name: 'Image à partager : Hadith, avec sa source' })
  expect(drawCard).toHaveBeenLastCalledWith(texts.Hadith, 'square')
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:image-1')
})

test.each([
  ['trop long', new TextTooLongError(), 'Ce texte est trop long pour le format « Story ».'],
  ['impossible à dessiner', new Error('EXEMPLE'), /L’image n’a pas pu être créée/],
])('explique quand le texte est %s', async (_name, error, message) => {
  drawCard.mockRejectedValue(error)
  open()
  expect((await screen.findByText(message)).getAttribute('role')).toBe('status')
  expect(screen.queryByRole('img')).toBeNull()
})
