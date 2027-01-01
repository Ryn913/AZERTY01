import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CardMaker } from './CardMaker'

const { drawCard, TextTooLongError } = vi.hoisted(() => ({
  drawCard: vi.fn<(text: object, format: string, signature: object) => Promise<Blob>>(),
  TextTooLongError: class extends Error {},
}))
vi.mock('./drawCard', () => ({ drawCard, TextTooLongError }))

// Textes fictifs : aucun vrai verset ni hadith dans le dépôt public.
const texts = {
  Verset: { arabic: 'هذا نص تجريبي', french: 'EXEMPLE traduction', source: 'EXEMPLE référence' },
  Hadith: { french: 'EXEMPLE hadith', source: 'EXEMPLE source' },
}

const signature = { link: 'localhost:3000', firstName: '' }
const share = vi.fn<(data: ShareData) => Promise<void>>()
let downloaded: string[] = []

beforeEach(() => {
  drawCard
    .mockReset()
    .mockImplementation((_text, format) => Promise.resolve(new Blob([format], { type: 'image/png' })))
  share.mockReset().mockResolvedValue()
  downloaded = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloaded.push(this.download)
  })
  let count = 0
  URL.createObjectURL = vi.fn(() => `blob:image-${++count}`)
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  for (const name of ['canShare', 'share', 'standalone']) Reflect.deleteProperty(navigator, name)
})

const allowSharing = () => Object.assign(navigator, { share, canShare: () => true })
const button = (name: string) => screen.findByRole<HTMLButtonElement>('button', { name })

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
  expect(drawCard).toHaveBeenLastCalledWith(texts.Verset, 'story', signature)

  fireEvent.click(screen.getByLabelText('Hadith'))
  fireEvent.click(screen.getByLabelText('Carré'))
  await screen.findByRole('img', { name: 'Image à partager : Hadith, avec sa source' })
  expect(drawCard).toHaveBeenLastCalledWith(texts.Hadith, 'square', signature)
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

test('ouvre le menu de partage avec l’image seule', async () => {
  allowSharing()
  open()
  fireEvent.click(await button('Partager l’image'))

  await waitFor(() => expect(share).toHaveBeenCalledOnce())
  const data = share.mock.calls[0]?.[0]
  expect(Object.keys(data ?? {})).toEqual(['files'])
  expect(data?.files?.map(({ name, type }) => [name, type])).toEqual([['ramadan-verset.png', 'image/png']])
  expect(downloaded).toEqual([])
})

test('télécharge l’image si l’appareil n’a pas de menu de partage', async () => {
  open()
  fireEvent.click(await button('Télécharger l’image'))

  expect(await screen.findByText(/^Image téléchargée/)).toBeTruthy()
  expect(downloaded).toEqual(['ramadan-verset.png'])
})

test.each([
  ['AbortError', 'menu fermé', []],
  ['InvalidStateError', 'menu déjà ouvert', []],
  ['NotAllowedError', 'partage refusé', ['ramadan-verset.png']],
])('%s (%s) : télécharge seulement si le partage est impossible', async (name, _reason, files) => {
  allowSharing()
  share.mockRejectedValue(new DOMException('EXEMPLE', name))
  open()
  fireEvent.click(await button('Partager l’image'))

  await waitFor(() => expect(share).toHaveBeenCalledOnce())
  await new Promise((resolve) => setTimeout(resolve))
  expect(downloaded).toEqual(files)
})

test('dans l’application installée sur iPhone, ne télécharge jamais : l’écran resterait bloqué', async () => {
  allowSharing()
  Object.assign(navigator, { standalone: true })
  share.mockRejectedValue(new DOMException('EXEMPLE', 'NotAllowedError'))
  open()
  fireEvent.click(await button('Partager l’image'))

  expect(await screen.findByText(/^L’image n’a pas pu être partagée/)).toBeTruthy()
  expect(downloaded).toEqual([])
})

test('le prénom est vide au départ, puis écrit sur l’image sans être enregistré', async () => {
  localStorage.setItem('ramadan:exemple', 'EXEMPLE déjà là')
  open()
  await button('Télécharger l’image')
  const input = screen.getByLabelText<HTMLInputElement>('Prénom (facultatif)')
  expect(input.value).toBe('')

  fireEvent.change(input, { target: { value: ' Exemple ' } })
  // L'ancienne image, sans le prénom, ne peut plus partir.
  expect((await button('Télécharger l’image')).disabled).toBe(true)
  await waitFor(async () => expect((await button('Télécharger l’image')).disabled).toBe(false))
  expect(drawCard).toHaveBeenLastCalledWith(texts.Verset, 'story', { ...signature, firstName: 'Exemple' })
  expect({ ...localStorage }).toEqual({ 'ramadan:exemple': 'EXEMPLE déjà là' })
  localStorage.clear()
})
