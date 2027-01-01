import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps, ComponentType } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../../lib/queryClient'
import { GoalsSection } from './GoalsSection'
import { GoalsToday } from './GoalsToday'

// Le vrai client Supabase, avec une fausse base en mémoire : les demandes envoyées sont donc les vraies.
const answer = vi.hoisted(() => vi.fn<(method: string, url: URL, body: unknown) => unknown>())
vi.mock('../../lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient('https://base-fictive.invalid', 'exemple', {
    global: {
      fetch: async (input, init) => {
        const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
        const result = await answer(init?.method ?? '', new URL(input as string), body)
        return result instanceof Response ? result : Response.json(result ?? null)
      },
    },
  })
  return { getSupabase: () => client }
})

type Goal = ReturnType<typeof goal>
type Progress = { date: string; amount: number }

const USER = '00000000-0000-0000-0000-000000000001'
const RAMADAN = { start: '2027-02-08', end: '2027-03-09' }
/** Le troisième jour. */
const TODAY = '2027-02-10'

const goal = (changes: object = {}) => ({
  id: 'exemple-1',
  type: 'pages',
  title: 'Livre exemple',
  target: 300,
  start_date: RAMADAN.start,
  end_date: RAMADAN.end,
  goal_progress: [] as Progress[],
  ...changes,
})

let goals: Goal[]
/** Ce que la base a reçu, sans les lectures. */
let writes: [string, unknown][]
/** Coupe la connexion avant ou après le prochain changement. « lost » : la liste ne peut pas être relue non plus. */
let cut: 'before' | 'after' | 'lost' | null
/** La prochaine lecture échoue. */
let isReadCut: boolean

beforeEach(() => {
  goals = []
  writes = []
  cut = null
  isReadCut = false
  answer.mockImplementation((method, url, body) => {
    const table = url.pathname.replace('/rest/v1/', '')
    if (method === 'GET') {
      expect(url.searchParams.get('user_id')).toBe(`eq.${USER}`)
      if (isReadCut) return Response.json({ code: 'XX000', message: 'Exemple' }, { status: 400 })
      return structuredClone(goals)
    }
    const lose = cut
    cut = null
    if (lose === 'before') throw new TypeError('Failed to fetch')
    writes.push([`${method} ${table}`, body])
    const isAbout = (name: string, value: string) => url.searchParams.get(name) === `eq.${value}`
    let status = 201
    if (table === 'goals' && method === 'POST') {
      const { user_id, ...fields } = body as Goal & { user_id: string }
      expect(user_id).toBe(USER)
      if (goals.some(({ id }) => id === fields.id)) status = 409
      else goals.push(goal(fields))
    } else if (table === 'goals') {
      goals = goals.flatMap((old) =>
        !isAbout('id', old.id) ? [old] : method === 'DELETE' ? [] : [{ ...old, ...(body as Goal) }],
      )
    } else if (method === 'POST') {
      const { goal_id, ...progress } = body as Progress & { goal_id: string }
      const target = goals.find(({ id }) => id === goal_id)!
      target.goal_progress = [...target.goal_progress.filter(({ date }) => date !== progress.date), progress]
    } else {
      for (const old of goals) {
        if (isAbout('goal_id', old.id)) {
          old.goal_progress = old.goal_progress.filter(({ date }) => !isAbout('date', date))
        }
      }
    }
    if (lose === 'lost') isReadCut = true
    if (lose === 'after' || lose === 'lost') throw new TypeError('Failed to fetch')
    return status === 409 ? Response.json({ code: '23505', message: 'Exemple' }, { status }) : null
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function open(today = TODAY, Screen: ComponentType<ComponentProps<typeof GoalsSection>> = GoalsSection) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Screen userId={USER} today={today} ramadan={RAMADAN} />
    </QueryClientProvider>,
  )
}

const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

test('dit que les objectifs sont privés, avec ou sans objectif', async () => {
  open()
  await screen.findByText(/privés : personne d’autre ne les voit, même dans le groupe familial/)
  cleanup()
  goals = [goal()]
  open()
  await screen.findByRole('heading', { name: 'Livre exemple' })
  screen.getByText(/privés : personne d’autre ne les voit, même dans le groupe familial/)
})

test('créer un objectif tel que proposé', async () => {
  open('2027-01-15')
  await press('Créer l’objectif')

  const notice = await screen.findByText('L’objectif est créé.')
  expect(document.activeElement).toBe(notice)
  expect(writes).toEqual([
    [
      'POST goals',
      {
        id: expect.any(String) as unknown,
        user_id: USER,
        type: 'juz',
        title: 'Finir le Coran',
        target: 30,
        start_date: '2027-02-08',
        end_date: '2027-03-09',
      },
    ],
  ])
  screen.getByText('0 sur 30 juz')
  screen.getByText('Début le lundi 8 février. Part du premier jour : 1 juz.')
  // Avant le premier jour, il n'y a rien à noter.
  expect(screen.queryByRole('button', { name: 'C’est lu' })).toBeNull()
  expect(screen.queryByText('Noter une autre quantité')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Créer l’objectif' })).toBeNull()
})

test.each([
  ['pendant le Ramadan', '2027-02-10', '2027-02-10', '2027-03-09'],
  ['le dernier jour', '2027-03-09', '2027-03-09', '2027-03-09'],
  ['après', '2027-03-10', '2027-03-10', ''],
])('%s, propose des dates utiles', async (_when, today, start, end) => {
  open(today)
  await screen.findByRole('button', { name: 'Créer l’objectif' })
  expect([field('Premier jour').value, field('Dernier jour').value]).toEqual([start, end])
})

test('compter en pages : le nombre est à choisir', async () => {
  open()
  await screen.findByRole('button', { name: 'Créer l’objectif' })
  fill('Compter en', 'pages')
  expect(field('Nombre de pages à lire').value).toBe('')
  await press('Créer l’objectif')
  expect(writes).toEqual([])

  fill('Nom de l’objectif', '   ')
  fill('Nombre de pages à lire', '280')
  await press('Créer l’objectif')
  expect(writes).toEqual([])

  fill('Nom de l’objectif', '  Livre exemple ')
  await press('Créer l’objectif')
  await screen.findByText('0 sur 280 pages')
  expect(writes[0]?.[1]).toMatchObject({ type: 'pages', title: 'Livre exemple', target: 280 })
})

test('le dernier jour ne peut pas être avant le premier', async () => {
  open()
  await screen.findByRole('button', { name: 'Créer l’objectif' })
  fill('Premier jour', '2027-03-20')
  await press('Créer l’objectif')
  expect(field('Dernier jour').validity.rangeUnderflow).toBe(true)
  expect(writes).toEqual([])
})

test('si la réponse se perd, l’objectif n’est pas créé deux fois', async () => {
  cut = 'after'
  open()
  await press('Créer l’objectif')
  await screen.findByText('L’objectif est créé.')
  expect(screen.queryByText(/n’est pas confirmé/)).toBeNull()
  expect(goals).toHaveLength(1)
})

test('si la liste ne peut pas être relue non plus, réessayer retrouve le même objectif', async () => {
  cut = 'lost'
  open()
  await press('Créer l’objectif')
  await screen.findByText(/L’enregistrement n’est pas confirmé/)
  expect(goals).toHaveLength(1)

  isReadCut = false
  await press('Créer l’objectif')
  await screen.findByText('L’objectif est créé.')
  expect(writes.map(([request]) => request)).toEqual(['POST goals', 'POST goals'])
  expect(goals).toHaveLength(1)
})

test('sans connexion, garde ce qui est écrit, puis crée un seul objectif', async () => {
  cut = 'before'
  open()
  await screen.findByRole('button', { name: 'Créer l’objectif' })
  fill('Nom de l’objectif', 'Livre exemple')
  await press('Créer l’objectif')
  await screen.findByText(/L’enregistrement n’est pas confirmé/)
  expect(field('Nom de l’objectif').value).toBe('Livre exemple')

  const button = screen.getByRole('button', { name: 'Créer l’objectif' })
  fireEvent.click(button)
  fireEvent.click(button)
  await screen.findByText('L’objectif est créé.')
  expect(goals.map(({ title }) => title)).toEqual(['Livre exemple'])
})

test('sans réseau : le dit sans attendre la relecture', async () => {
  open()
  await screen.findByRole('button', { name: 'Créer l’objectif' })
  answer.mockImplementation((method) => {
    if (method === 'GET') return new Promise(() => undefined)
    throw new TypeError('Failed to fetch')
  })
  await press('Créer l’objectif')
  await screen.findByText(/L’enregistrement n’est pas confirmé/)
})

test('noter la part du jour en un geste', async () => {
  goals = [goal()]
  open()
  // 300 pages sur les 28 jours qui restent : 11 le premier jour.
  await screen.findByText('Part du jour : 11 pages.')
  await press('C’est lu')

  const result = await screen.findByText('La part du jour est lue. Demain : 11 pages.')
  await waitFor(() => expect(document.activeElement).toBe(result))
  expect(writes).toEqual([['POST goal_progress', { goal_id: 'exemple-1', date: TODAY, amount: 11 }]])
  screen.getByText('11 sur 300 pages')
  expect(screen.queryByRole('button', { name: 'C’est lu' })).toBeNull()
})

test('corriger la quantité du jour, puis l’effacer', async () => {
  goals = [goal({ goal_progress: [{ date: '2027-02-08', amount: 20 }, { date: TODAY, amount: 10 }] })]
  open()
  const label = 'Total lu aujourd’hui, en pages'
  expect((await screen.findByLabelText<HTMLInputElement>(label)).value).toBe('10')
  fill(label, '4')
  await press('Enregistrer')
  await screen.findByText('24 sur 300 pages')
  screen.getByText('Part du jour : 10 pages. Reste : 6 pages.')

  // Le bouton ajoute ce qui reste de la part du jour.
  await press('C’est lu')
  await screen.findByText('30 sur 300 pages')
  fill(label, '0')
  await press('Enregistrer')
  await screen.findByText('20 sur 300 pages')
  expect(writes.map(([request]) => request)).toEqual([
    'POST goal_progress',
    'POST goal_progress',
    'DELETE goal_progress',
  ])
  expect(goals[0]?.goal_progress).toEqual([{ date: '2027-02-08', amount: 20 }])
})

test('terminer un objectif, et revenir sur une erreur', async () => {
  goals = [goal({ target: 30, goal_progress: [{ date: '2027-02-08', amount: 12 }] })]
  open()
  await press('Tout est lu, terminer l’objectif')
  await screen.findByText('Objectif terminé.')
  screen.getByText('30 sur 30 pages')
  expect(screen.queryByRole('button', { name: /lu/ })).toBeNull()

  fill('Total lu aujourd’hui, en pages', '0')
  await press('Enregistrer')
  await screen.findByText('12 sur 30 pages')
})

test('une avancée non confirmée le dit, sauf si elle est bien enregistrée', async () => {
  goals = [goal()]
  cut = 'before'
  open()
  await press('C’est lu')
  await screen.findByText(/L’avancée n’est pas confirmée/)
  screen.getByText('0 sur 300 pages')

  cut = 'after'
  await press('C’est lu')
  await screen.findByText('11 sur 300 pages')
  expect(screen.queryByText(/L’avancée n’est pas confirmée/)).toBeNull()
})

test('après la date de fin, aucun reproche et de quoi continuer', async () => {
  goals = [goal({ goal_progress: [{ date: '2027-02-08', amount: 299 }] })]
  open('2027-03-10')
  await screen.findByText(
    'La période choisie est finie. Reste : 1 page. Une nouvelle date de fin permet de continuer.',
  )
  expect(document.body.textContent).not.toMatch(/retard|manqué|échou/i)
})

test('modifier un objectif, sans changer son unité', async () => {
  goals = [goal()]
  open()
  await screen.findByText('Modifier ou supprimer')
  expect(screen.queryByLabelText('Compter en')).toBeNull()
  fill('Nom de l’objectif', 'Autre exemple')
  fill('Nombre de pages à lire', '56')
  await press('Enregistrer les changements')

  await screen.findByText('L’objectif est modifié.')
  screen.getByRole('heading', { name: 'Autre exemple' })
  screen.getByText('Part du jour : 2 pages.')
  expect(writes).toEqual([
    [
      'PATCH goals',
      { type: 'pages', title: 'Autre exemple', target: 56, start_date: RAMADAN.start, end_date: RAMADAN.end },
    ],
  ])
})

test('supprimer un seul objectif, après une coupure', async () => {
  goals = [goal(), goal({ id: 'exemple-2', title: 'Deuxième exemple' })]
  cut = 'before'
  open()
  const card = (await screen.findByRole('heading', { name: 'Deuxième exemple' })).closest('li')!
  const button = within(card).getByRole('button', { name: 'Supprimer définitivement' })
  fireEvent.click(button)
  await within(card).findByText(/La suppression n’est pas confirmée/)
  expect(screen.getAllByText(/La suppression n’est pas confirmée/)).toHaveLength(1)
  expect(screen.queryByText('L’objectif est supprimé.')).toBeNull()

  fireEvent.click(button)
  const notice = await screen.findByText('L’objectif est supprimé.')
  expect(document.activeElement).toBe(notice)
  expect(goals.map(({ id }) => id)).toEqual(['exemple-1'])
  expect(screen.queryByRole('heading', { name: 'Deuxième exemple' })).toBeNull()
})

test('ajouter un deuxième objectif', async () => {
  goals = [goal()]
  open()
  await press('Ajouter un objectif')
  await press('Créer l’objectif')
  await screen.findByText('L’objectif est créé.')
  expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual([
    'Livre exemple',
    'Finir le Coran',
  ])
  // Un troisième aurait un autre identifiant.
  await press('Ajouter un objectif')
  await press('Créer l’objectif')
  await waitFor(() => expect(new Set(goals.map(({ id }) => id)).size).toBe(3))
})

test('si la lecture échoue, le dit et permet de réessayer', async () => {
  goals = [goal()]
  answer.mockImplementationOnce(() => Response.json({ code: 'XX000', message: 'Exemple' }, { status: 400 }))
  open()
  await screen.findByText('Impossible de lire les objectifs pour le moment.')
  await press('Réessayer')
  await screen.findByRole('heading', { name: 'Livre exemple' })
})

test('sur l’écran « Aujourd’hui », seulement les objectifs du jour', async () => {
  goals = [
    goal({ id: '1', title: 'En cours' }),
    goal({ id: '2', title: 'Terminé hier', target: 5, goal_progress: [{ date: '2027-02-09', amount: 5 }] }),
    goal({ id: '3', title: 'Terminé aujourd’hui', target: 5, goal_progress: [{ date: TODAY, amount: 5 }] }),
    goal({ id: '4', title: 'Plus tard', start_date: '2027-02-11' }),
    goal({ id: '5', title: 'Fini', start_date: '2027-02-01', end_date: '2027-02-09' }),
  ]
  open(TODAY, GoalsToday)
  await screen.findByRole('heading', { name: 'En cours', level: 3 })
  expect(screen.getAllByRole('heading').map(({ textContent }) => textContent)).toEqual([
    'En cours',
    'Terminé aujourd’hui',
  ])
  await press('C’est lu')
  await screen.findByText('La part du jour est lue. Demain : 11 pages.')
})
