import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import type { Item } from './shoppingItems'
import { ShoppingList } from './ShoppingList'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const USER_ID = '00000000-0000-0000-0000-000000000001'
const FAMILY_ID = 'ffffffff-0000-0000-0000-000000000000'
const TABLE = '/rest/v1/shopping_items'
const READ = `GET ${TABLE}?select=id,label,checked_at,created_at&family_id=eq.${FAMILY_ID}`

/** La liste de la fausse base. */
let items: Item[]
/** Quand il est faux, la base lit mais ne change rien, sans erreur : comme à la fin de l'essai. */
let isPremium: boolean
/** Remplace la réponse à un changement, par exemple par une panne ou une attente. */
let onWrite: ((request: string) => unknown) | undefined

const item = (id: string, minute: number, isChecked = false): Item => ({
  id,
  label: `Article ${id}`,
  created_at: `2026-12-01T12:0${minute}:00+00:00`,
  checked_at: isChecked ? '2026-12-01T13:00:00+00:00' : null,
})

function write(request: string, body: unknown) {
  const [method] = request.split(' ')
  if (method === 'POST') {
    const { id, label } = body as Item
    if (items.some((known) => known.id === id)) return failure('23505', 409)
    items.push({ id, label, checked_at: null, created_at: new Date().toISOString() })
    return [{ id }]
  }
  const id = /id=eq\.([^&]+)/.exec(request)?.[1]
  const target = items.find((known) => known.id === id)
  if (!target || !isPremium) return []
  if (method === 'DELETE') items = items.filter((known) => known !== target)
  else target.checked_at = (body as Item).checked_at
  return [{ id }]
}

beforeEach(() => {
  items = [item('a', 1), item('b', 2), item('c', 3, true)]
  isPremium = true
  onWrite = undefined
  answer.mockImplementation(async (request, body) => {
    if (request === READ) return structuredClone(items)
    const replaced = await onWrite?.(request)
    return replaced ?? write(request, body)
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

function open(canEdit = true) {
  const queryClient = createQueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <ShoppingList userId={USER_ID} familyId={FAMILY_ID} canEdit={canEdit} />
    </QueryClientProvider>,
  )
  return queryClient
}

const box = (name: string) => screen.findByRole<HTMLInputElement>('checkbox', { name })
const labels = () => screen.getAllByRole('checkbox').map((input) => input.closest('label')?.textContent)
const writes = (method: string) => answer.mock.calls.filter(([request]) => request.startsWith(method))
const field = () => screen.findByLabelText<HTMLInputElement>('Ajouter un article')
async function add(label: string) {
  fireEvent.change(await field(), { target: { value: label } })
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
}

test('ajoute un article en haut de la liste, et garde le champ prêt pour le suivant', async () => {
  open()
  await add('  Exemple nouveau ')
  await waitFor(() => expect(labels()).toEqual(['Exemple nouveau', 'Article b', 'Article a', 'Article c']))
  expect((await field()).value).toBe('')
  expect(document.activeElement).toBe(await field())
  screen.getByText('« Exemple nouveau » est ajouté.')
  expect(writes('POST')).toHaveLength(1)
  expect(writes('POST')[0]?.[1]).toMatchObject({ family_id: FAMILY_ID, label: 'Exemple nouveau' })
})

test('un article sans nom n’est pas envoyé', async () => {
  open()
  await add('   ')
  expect(writes('POST')).toEqual([])
})

test('coupure pendant l’ajout : réessayer ne l’ajoute pas deux fois', async () => {
  open()
  onWrite = () => failure()
  await add('Exemple')
  await screen.findByText(/L’ajout n’est pas confirmé/)
  expect((await field()).value).toBe('Exemple')

  onWrite = undefined
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
  await box('Exemple')
  const sent = writes('POST').map(([, body]) => (body as Item).id)
  expect(sent).toHaveLength(2)
  expect(new Set(sent).size).toBe(1)
  await waitFor(() => expect(screen.queryByText(/n’est pas confirmé/)).toBeNull())
})

test('réponse perdue après l’ajout : l’article apparaît, sans message d’erreur', async () => {
  open()
  await field()
  onWrite = (request) => {
    write(request, answer.mock.lastCall?.[1])
    return failure()
  }
  await add('Exemple')
  await box('Exemple')
  await waitFor(() => expect(screen.queryByText(/n’est pas confirmé/)).toBeNull())
})

test('cocher réagit tout de suite, puis l’article passe en bas', async () => {
  open()
  let release = () => {}
  onWrite = () => new Promise<void>((resolve) => (release = resolve))
  const checkbox = await box('Article b')
  fireEvent.click(checkbox)
  // Sans attendre : la case ne revient jamais en arrière, même un instant.
  expect(checkbox.checked).toBe(true)
  fireEvent.click(checkbox)
  expect(checkbox.checked).toBe(true)
  expect(labels()[0]).toBe('Article b')

  await waitFor(() => expect(writes('PATCH')).toHaveLength(1))
  release()
  await waitFor(() => expect(labels()).toEqual(['Article a', 'Article b', 'Article c']))

  onWrite = undefined
  fireEvent.click(await box('Article b'))
  await waitFor(() => expect(labels()).toEqual(['Article b', 'Article a', 'Article c']))
})

test('deux personnes cochent en même temps : rien ne se perd', async () => {
  open()
  await box('Article a')
  // Un proche coche « a » juste avant que « b » soit coché ici.
  items[0]!.checked_at = '2026-12-01T12:30:00+00:00'
  fireEvent.click(await box('Article b'))
  await waitFor(async () => {
    expect((await box('Article a')).checked).toBe(true)
    expect((await box('Article b')).checked).toBe(true)
  })
  expect(items.every(({ checked_at }) => checked_at)).toBe(true)
  expect(writes('PATCH')).toHaveLength(1)
})

test('cocher plusieurs articles à la suite n’en oublie aucun', async () => {
  open()
  fireEvent.click(await box('Article a'))
  fireEvent.click(await box('Article b'))
  await waitFor(() => expect(items.every(({ checked_at }) => checked_at)).toBe(true))
  await waitFor(async () => {
    expect((await box('Article a')).checked).toBe(true)
    expect((await box('Article b')).checked).toBe(true)
  })
})

test('retirer un article le dit, sans perdre le focus', async () => {
  open()
  fireEvent.click(await screen.findByRole('button', { name: /Retirer.*Article a/ }))
  const message = await screen.findByText(/Article a.*est retiré/)
  expect(document.activeElement).toBe(message)
  expect(labels()).toEqual(['Article b', 'Article c'])

  await add('Article a')
  await box('Article a')
  expect(screen.queryByText(/est retiré/)).toBeNull()
})

test('mauvais réseau : la case revient comme avant, et le message est sous l’article', async () => {
  open()
  onWrite = () => failure()
  fireEvent.click(await box('Article a'))
  const message = await screen.findByText(/Ce changement n’est pas confirmé/)
  within(message.closest('li') as HTMLElement).getByRole('checkbox', { name: 'Article a' })
  expect((await box('Article a')).checked).toBe(false)

  onWrite = undefined
  fireEvent.click(await box('Article a'))
  await waitFor(() => expect(labels()).toEqual(['Article b', 'Article a', 'Article c']))
  expect(screen.queryByText(/n’est pas confirmé/)).toBeNull()
})

test('essai fini entre-temps : le dit et relit toutes les données', async () => {
  const queryClient = open()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  await box('Article a')
  isPremium = false
  fireEvent.click(await box('Article a'))
  await screen.findByText(/Ce changement n’est pas confirmé/)
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['personal', USER_ID] })
  expect((await box('Article a')).checked).toBe(false)
})

test('les changements des proches arrivent seuls', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  open()
  await box('Article a')
  items.push(item('d', 4))
  await act(() => vi.advanceTimersByTimeAsync(10_000))
  await box('Article d')
})

test('sans Premium, la liste se lit seulement', async () => {
  open(false)
  const checkbox = await box('Article c')
  expect(checkbox.checked).toBe(true)
  expect(checkbox.disabled).toBe(true)
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByLabelText('Ajouter un article')).toBeNull()
})

test('dit quand la liste est vide, et permet de réessayer après une panne', async () => {
  items = []
  answer.mockImplementationOnce(() => failure())
  open()
  await screen.findByText('Impossible de lire la liste de courses pour le moment.')
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByText('La liste est vide.')
})
