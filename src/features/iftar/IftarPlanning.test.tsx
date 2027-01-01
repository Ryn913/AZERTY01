import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import { IftarPlanning } from './IftarPlanning'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const person = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
const FAMILY_ID = 'ffffffff-0000-0000-0000-000000000000'
const DAYS = Array.from({ length: 10 }, (_, i) => `2027-02-${String(i + 8).padStart(2, '0')}`)
const READ =
  'GET /rest/v1/iftar_meals?select=date,cook_id,menu' +
  `&family_id=eq.${FAMILY_ID}&date=gte.2027-02-08&date=lte.2027-02-17`
const SAVE = 'POST /rest/v1/iftar_meals?on_conflict=family_id,date'

type Row = { date: string; cook_id: string | null; menu: string | null }
/** Les repas de la fausse base, par jour. */
let rows: Record<string, Row>
/** Simule une panne. */
let broken: { [request: string]: boolean }

beforeEach(() => {
  rows = { '2027-02-08': { date: '2027-02-08', cook_id: person(2), menu: 'Menu exemple' } }
  broken = {}
  answer.mockImplementation((request, body) => {
    if (broken[request]) return failure()
    if (request === READ) return Object.values(rows)
    if (request !== SAVE) return failure('EXEMPLE', 404)
    const { date, cook_id, menu } = body as Partial<Row> & { date: string }
    const row = (rows[date] ??= { date, cook_id: null, menu: null })
    // Comme la base : un champ absent de la demande ne change pas.
    if (cook_id !== undefined) row.cook_id = cook_id
    if (menu !== undefined) row.menu = menu
    return null
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

function open({ canEdit = true, today = '2027-02-08' } = {}) {
  const queryClient = createQueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <IftarPlanning
        userId={person(1)}
        familyId={FAMILY_ID}
        members={[
          { id: person(1), firstName: 'Exemple 1' },
          { id: person(2), firstName: 'Exemple 2' },
        ]}
        today={today}
        days={DAYS}
        canEdit={canEdit}
      />
    </QueryClientProvider>,
  )
  return queryClient
}

const saves = () => answer.mock.calls.filter(([request]) => request === SAVE).map(([, body]) => body)
const day = async (name: string) =>
  within((await screen.findByRole('heading', { name })).closest('li') as HTMLElement)
const edit = async (name: string) => {
  const item = await day(name)
  fireEvent.click(item.getByRole('button'))
  return item
}
const cookField = () => screen.getByLabelText<HTMLSelectElement>(/Qui cuisine/)
const menuField = () => screen.getByLabelText<HTMLTextAreaElement>('Menu')
const type = (menu: string) => fireEvent.change(menuField(), { target: { value: menu } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

test('montre la semaine en cours, puis celle qu’on choisit', async () => {
  rows['2027-02-16'] = { date: '2027-02-16', cook_id: person(1), menu: null }
  open()
  const monday = await day('lundi 8 février')
  monday.getByText('Menu exemple')
  monday.getByText(/Cuisine.*Exemple 2/)
  monday.getByText('Aujourd’hui')
  expect(screen.getAllByRole('listitem')).toHaveLength(7)
  expect(screen.getAllByText('Rien de prévu')).toHaveLength(6)

  fireEvent.change(screen.getByLabelText('Semaine'), { target: { value: '1' } })
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
  const tuesday = await day('mardi 16 février')
  tuesday.getByText('Menu pas encore choisi')
  tuesday.getByText(/Cuisine.*Exemple 1 \(moi\)/)
  expect(screen.queryByText('Aujourd’hui')).toBeNull()
})

test('prévoit un repas : un seul envoi, puis le planning à jour', async () => {
  open()
  const item = await edit('mardi 9 février')
  expect(document.activeElement).toBe(cookField())
  fireEvent.change(cookField(), { target: { value: person(1) } })
  type('  Autre menu  ')
  const button = screen.getByRole('button', { name: 'Enregistrer' })
  fireEvent.click(button)
  fireEvent.click(button)

  const message = await item.findByText('C’est enregistré.')
  expect(document.activeElement).toBe(message)
  item.getByText('Autre menu')
  item.getByText(/Cuisine.*Exemple 1 \(moi\)/)
  item.getByRole('button', { name: 'Modifier le repas du mardi 9 février' })
  expect(saves()).toEqual([
    { family_id: FAMILY_ID, date: '2027-02-09', cook_id: person(1), menu: 'Autre menu' },
  ])
})

test('deux proches changent le même repas : chaque choix reste', async () => {
  open()
  const item = await edit('lundi 8 février')
  // Pendant la saisie, un autre membre change le cuisinier.
  rows['2027-02-08']!.cook_id = person(1)
  type('Menu changé')
  save()
  await item.findByText('Menu changé')
  item.getByText(/Cuisine.*Exemple 1/)
  expect(saves()).toEqual([{ family_id: FAMILY_ID, date: '2027-02-08', menu: 'Menu changé' }])
})

test('les changements des proches arrivent seuls, sans toucher à la saisie', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  open()
  await edit('lundi 8 février')
  type('Ma saisie')
  rows['2027-02-08']!.menu = 'Menu d’un proche'
  rows['2027-02-10'] = { date: '2027-02-10', cook_id: null, menu: 'Nouveau repas' }
  await act(() => vi.advanceTimersByTimeAsync(30_000))
  await screen.findByText('Nouveau repas')
  expect(menuField().value).toBe('Ma saisie')
})

test('annuler ne change rien et revient au bouton', async () => {
  open()
  const item = await edit('lundi 8 février')
  type('Jamais envoyé')
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
  item.getByText('Menu exemple')
  expect(document.activeElement).toBe(item.getByRole('button'))
  expect(saves()).toEqual([])
})

test('enregistrer sans rien changer n’envoie rien', async () => {
  open()
  const item = await edit('lundi 8 février')
  save()
  await item.findByText('C’est enregistré.')
  expect(saves()).toEqual([])
})

test('tout vider remet le jour à « Rien de prévu »', async () => {
  open()
  const item = await edit('lundi 8 février')
  fireEvent.change(cookField(), { target: { value: '' } })
  type(' ')
  save()
  await item.findByText('Rien de prévu')
  expect(saves()).toEqual([{ family_id: FAMILY_ID, date: '2027-02-08', cook_id: null, menu: null }])
})

test('coupure : garde la saisie, relit les données et permet de réessayer', async () => {
  const queryClient = open()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const item = await edit('lundi 8 février')
  type('Menu changé')
  broken[SAVE] = true
  save()
  await screen.findByText(/L’enregistrement n’est pas confirmé/)
  expect(menuField().value).toBe('Menu changé')
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['personal', person(1)] })

  broken[SAVE] = false
  save()
  await item.findByText('C’est enregistré.')
  item.getByText('Menu changé')
})

test('sans Premium, tout se lit mais rien ne se modifie', async () => {
  open({ canEdit: false })
  const monday = await day('lundi 8 février')
  monday.getByText('Menu exemple')
  expect(screen.queryByRole('button')).toBeNull()
})

test('un cuisinier qui n’est plus dans le groupe n’est pas affiché', async () => {
  rows['2027-02-08']!.cook_id = person(3)
  open()
  const monday = await day('lundi 8 février')
  monday.getByText(/Cuisine.*pas encore décidé/)
})

test('si la base ne répond pas, permet de réessayer', async () => {
  broken[READ] = true
  open()
  await screen.findByText('Impossible de lire le planning pour le moment.')
  broken[READ] = false
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByText('Menu exemple')
})
