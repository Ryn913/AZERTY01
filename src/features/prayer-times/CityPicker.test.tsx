import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CityPicker } from './CityPicker'

const list = [
  'Paris\tFR\t75\t48.85\t2.35\tEurope/Paris\t',
  'Saint-Denis\tFR\t93\t48.94\t2.35\tEurope/Paris\t',
  'Saint-Denis\tRE\t\t-20.88\t55.45\tIndian/Reunion\t',
  ...Array.from({ length: 9 }, (_, i) => `Exemple ${i}\tFR\t0${i}\t45.00\t${i}.00\tEurope/Paris\t`),
].join('\n')

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockImplementation(async () => new Response(list))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const search = (text: string) =>
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } })
const status = () => screen.getByRole('status').textContent

test('choisit une ville et la retrouve après fermeture', async () => {
  render(<CityPicker />)
  expect(screen.getByText('Aucune ville choisie.')).toBeTruthy()

  search('saint denis')
  fireEvent.click(await screen.findByRole('button', { name: 'Saint-Denis (93), France' }))

  expect(status()).toBe('Ville enregistrée sur cet appareil.')
  expect(document.activeElement?.textContent).toBe('Saint-Denis (93), France')
  expect(screen.queryByRole('list')).toBeNull()

  cleanup()
  render(<CityPicker />)
  expect(screen.getByText('Saint-Denis').parentElement?.textContent).toBe('Saint-Denis (93), France')
  expect(screen.getByLabelText('Changer de ville')).toBeTruthy()
})

test('n’envoie jamais la recherche ni la ville choisie', async () => {
  render(<CityPicker />)
  search('paris')
  fireEvent.click(await screen.findByRole('button', { name: /^Paris/ }))

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, options] = fetchMock.mock.calls[0] ?? []
  expect(url).toMatch(/cities[^/?]*\.txt$/)
  expect(options?.body).toBeUndefined()
})

test('annonce le nombre de villes, et explique quoi faire si rien n’est trouvé', async () => {
  render(<CityPicker />)
  search('saint-denis')
  await screen.findByText('2 villes trouvées.')

  search('exemple')
  expect(status()).toBe('Voici 8 villes. Écrire plus de lettres pour préciser.')
  expect(screen.getAllByRole('listitem')).toHaveLength(8)

  search('xyzville')
  expect(status()).toBe('Aucune ville trouvée. Vérifier le nom ou choisir une grande ville proche.')
  expect(screen.queryByRole('list')).toBeNull()
})

test.each([
  ['hors ligne', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ['erreur du serveur', async () => new Response('', { status: 500 })],
  ['page HTML à la place de la liste', async () => new Response('<!doctype html>')],
])('propose de réessayer : %s', async (_, failure) => {
  fetchMock.mockImplementationOnce(failure)
  render(<CityPicker />)

  await screen.findByRole('alert')
  search('paris')
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

  expect(await screen.findByRole('button', { name: 'Paris (75), France' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('prévient si l’appareil refuse l’enregistrement', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('plein', 'QuotaExceededError')
  })
  render(<CityPicker />)
  search('paris')
  fireEvent.click(await screen.findByRole('button', { name: /^Paris/ }))

  expect(status()).toContain('n’a pas pu être enregistrée')
  expect(screen.getByText('Aucune ville choisie.')).toBeTruthy()
})
