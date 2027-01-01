import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../../lib/queryClient'
import { FamilySection } from './FamilySection'

// Le vrai client Supabase, avec de fausses réponses : les demandes envoyées sont donc les vraies.
const answer = vi.hoisted(() => vi.fn<(request: string, body: unknown) => unknown>())
vi.mock('../../lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient('https://base-fictive.invalid', 'exemple', {
    global: {
      fetch: async (input, init) => {
        const { pathname, search } = new URL(input as string)
        const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
        const result = await answer(`${init?.method} ${pathname}${decodeURIComponent(search)}`, body)
        return result instanceof Response ? result : Response.json(result ?? null)
      },
    },
  })
  return { getSupabase: () => client }
})

const person = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
const READ =
  'GET /rest/v1/families?select=name,owner_id,family_members!family_id(user_id,profiles(display_name))' +
  '&family_members.order=joined_at.asc'
const CREATE = 'POST /rest/v1/rpc/create_family'

/** Un groupe fictif, dont la personne 1 est propriétaire. */
const family = (size: number, name = 'Famille Exemple') => ({
  name,
  owner_id: person(1),
  family_members: Array.from({ length: size }, (_, i) => ({
    user_id: person(i + 1),
    profiles: { display_name: `Exemple ${i + 1}` },
  })),
})
const failure = (code = 'XX000', status = 500) =>
  Response.json({ code, message: 'Exemple de panne', details: null, hint: null }, { status })
const cutOff = () => {
  throw new TypeError('Failed to fetch')
}

/** Ce que la base répond. Une fonction peut simuler une panne. */
let base: Record<string, () => unknown>

beforeEach(() => {
  base = { [READ]: () => [] }
  answer.mockImplementation((request) => base[request]?.())
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function open(userId = person(1)) {
  const queryClient = createQueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <FamilySection userId={userId} />
    </QueryClientProvider>,
  )
  return queryClient
}

const creations = () => answer.mock.calls.filter(([request]) => request === CREATE)
const nameField = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Nom du groupe' })
const members = () => screen.getAllByRole('listitem').map((item) => item.textContent)

async function create(name: string) {
  fireEvent.change(await nameField(), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Créer le groupe' }))
}

test('sans groupe, explique quoi faire', async () => {
  open()
  await nameField()
  screen.getByText(/Un groupe réunit jusqu’à 6 proches/)
  screen.getByText(/Lui demander un lien d’invitation/)
  screen.getByRole('button', { name: 'Créer le groupe' })
})

test('créer un groupe : on en devient le propriétaire', async () => {
  base[CREATE] = () => {
    base[READ] = () => [family(1)]
    return 'ffffffff-0000-0000-0000-000000000000'
  }
  open()
  await create('  Famille Exemple ')

  const message = await screen.findByText('Le groupe est créé.')
  expect(document.activeElement).toBe(message)
  screen.getByRole('heading', { name: 'Famille Exemple' })
  expect(members()).toEqual(['Exemple 1 (moi)Propriétaire du groupe'])
  screen.getByText('Il reste 5 places sur 6.')
  expect(creations()).toEqual([[CREATE, { name: 'Famille Exemple' }]])
})

test.each(['', '   '])('un nom vide (« %s ») est refusé', async (name) => {
  open()
  await create(name)
  await Promise.resolve()
  expect(creations()).toEqual([])
  expect((await nameField()).value).toBe('')
})

test('un double clic crée un seul groupe', async () => {
  let finish: (id: string) => void = () => undefined
  base[CREATE] = () => new Promise<string>((resolve) => (finish = resolve))
  open()
  await create('Famille Exemple')
  // Tout de suite, puis une fois l'attente affichée.
  fireEvent.click(screen.getByRole('button', { name: 'Créer le groupe' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Création…' }))

  await waitFor(() => expect(creations()).toHaveLength(1))
  base[READ] = () => [family(1)]
  finish('ffffffff-0000-0000-0000-000000000000')
  await screen.findByText('Le groupe est créé.')
  expect(creations()).toHaveLength(1)
})

test('coupure avant la base : le nom reste écrit, et on peut réessayer', async () => {
  base[CREATE] = cutOff
  open()
  await create('Famille Exemple')
  await screen.findByText(/La création du groupe n’est pas confirmée/)
  expect((await nameField()).value).toBe('Famille Exemple')

  base[CREATE] = () => {
    base[READ] = () => [family(1)]
  }
  fireEvent.click(screen.getByRole('button', { name: 'Créer le groupe' }))
  await screen.findByText('Le groupe est créé.')
})

test('coupure après la création : le groupe créé apparaît', async () => {
  base[CREATE] = () => {
    base[READ] = () => [family(1)]
    return cutOff()
  }
  open()
  await create('Famille Exemple')
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  expect(screen.queryByText(/n’est pas confirmée/)).toBeNull()
})

test.each([
  ['Famille Exemple', 'Le groupe est créé.'],
  ['Autre nom', 'Ce compte a déjà un groupe. Le voici.'],
])('groupe déjà en base, nom demandé « %s » : « %s »', async (name, message) => {
  base[CREATE] = () => {
    base[READ] = () => [family(1)]
    return failure('ALREADY_IN_FAMILY', 400)
  }
  open()
  await create(name)
  await screen.findByText(message)
  screen.getByRole('heading', { name: 'Famille Exemple' })
})

test('accord retiré sur un autre appareil : relit toutes les données de la personne', async () => {
  base[CREATE] = () => failure('CONSENT_REQUIRED', 400)
  const queryClient = open()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  await create('Famille Exemple')
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['personal', person(1)] }))
})

test.each([
  [1, 'Il reste 5 places sur 6.'],
  [5, 'Il reste 1 place sur 6.'],
  [6, 'Le groupe est complet, avec 6 membres.'],
])('avec %i membre(s) : « %s »', async (size, text) => {
  base[READ] = () => [family(size)]
  open()
  await screen.findByText(text)
  expect(members()).toHaveLength(size)
})

test('un membre voit les autres et qui est propriétaire', async () => {
  base[READ] = () => [family(3)]
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  expect(members()).toEqual(['Exemple 1Propriétaire du groupe', 'Exemple 2 (moi)', 'Exemple 3'])
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('base en panne : ne propose pas de créer un groupe, et permet de réessayer', async () => {
  base[READ] = () => failure('42501', 403)
  open()
  await screen.findByText('Impossible de lire le groupe pour le moment.')
  expect(screen.queryByRole('textbox')).toBeNull()

  base[READ] = () => [family(2)]
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
})

test('si la mise à jour échoue, garde la liste et le dit', async () => {
  base[READ] = () => [family(2)]
  const queryClient = open()
  await screen.findByRole('heading', { name: 'Famille Exemple' })

  base[READ] = () => failure('42501', 403)
  await queryClient.invalidateQueries()
  await screen.findByText(/Cette liste n’a pas pu être mise à jour/)
  expect(members()).toHaveLength(2)
})
