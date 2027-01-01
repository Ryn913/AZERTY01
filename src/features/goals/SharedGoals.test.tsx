import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import type { Part, SharedGoal } from './parts'
import { SharedGoals } from './SharedGoals'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const ME = '00000000-0000-0000-0000-000000000001'
const RELATIVE = '00000000-0000-0000-0000-000000000002'
const FAMILY_ID = 'ffffffff-0000-0000-0000-000000000000'
const PARTS = '/rest/v1/goal_parts'
const GOALS = '/rest/v1/goals'
const CHOOSE = '/rest/v1/rpc/set_active_goal'
const RAMADAN = { start: '2027-02-08', end: '2027-03-09' }
const TODAY = '2027-02-10'

const part = (part_number: number, assigned_to: string | null, isRead = false): Part => ({
  part_number,
  assigned_to,
  completed_at: isRead ? '2027-02-09T18:00:00+00:00' : null,
})
const goal = (goal_parts: Part[] = [], changes: Partial<SharedGoal> = {}): SharedGoal => ({
  id: 'objectif',
  type: 'juz',
  title: 'Lecture exemple',
  target: 5,
  start_date: RAMADAN.start,
  end_date: RAMADAN.end,
  is_active: true,
  goal_parts,
  ...changes,
})

/** Ce que contient la fausse base. */
let goals: SharedGoal[]
/** Comme dans la vraie base : sans Premium, seul l'objectif actif change. */
let isPremium: boolean
/** Remplace la réponse à un changement, par exemple par une panne ou une attente. */
let onWrite: ((request: string) => unknown) | undefined

/** Comme la vraie base : une part n'a qu'une personne, et chacun ne change que les siennes. */
function write(request: string, body: unknown) {
  const [method, url = ''] = request.split(' ')
  if (url.startsWith(CHOOSE)) {
    const { goal_id } = body as { goal_id: string }
    for (const known of goals) known.is_active = known.id === goal_id
    return null
  }
  if (url.startsWith(PARTS)) {
    const goalId = method === 'POST' ? (body as { goal_id: string }).goal_id : /goal_id=eq\.([^&]+)/.exec(url)?.[1]
    const parts = goals.find((known) => known.id === goalId)!.goal_parts
    if (method === 'POST') {
      const { part_number } = body as Part
      if (parts.some((known) => known.part_number === part_number)) return failure('23505', 409)
      parts.push(part(part_number, ME))
      return [{ part_number }]
    }
    const number = Number(/part_number=eq\.(\d+)/.exec(url)?.[1])
    const mine = parts.find((known) => known.part_number === number && known.assigned_to === ME)
    if (!mine) return []
    if (method === 'DELETE') parts.splice(parts.indexOf(mine), 1)
    else mine.completed_at = (body as Part).completed_at
    return [{ part_number: number }]
  }
  if (method === 'POST') {
    const { id, type, title, target, start_date, end_date } = body as SharedGoal
    if (goals.some((known) => known.id === id)) return failure('23505', 409)
    const is_active = !goals.some((known) => known.is_active)
    if (!is_active && !isPremium) return failure('42501', 403)
    goals.push({ id, type, title, target, start_date, end_date, is_active, goal_parts: [] })
    return null
  }
  const target = goals.find((known) => url.includes(`id=eq.${known.id}`))
  if (!target) return []
  if (method === 'DELETE') goals = goals.filter((known) => known !== target)
  else Object.assign(target, body)
  return [{ id: target.id }]
}

beforeEach(() => {
  goals = [goal([part(1, RELATIVE, true), part(2, RELATIVE), part(3, ME)])]
  isPremium = false
  onWrite = undefined
  answer.mockImplementation(async (request, body) => {
    if (request.startsWith('GET')) {
      expect(request).toContain(`family_id=eq.${FAMILY_ID}`)
      return structuredClone(goals)
    }
    const replaced = await onWrite?.(request)
    return replaced ?? write(request, body)
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

function open({ isOwner = false, today = TODAY } = {}) {
  const members = [
    { id: ME, firstName: 'Exemple', isOwner },
    { id: RELATIVE, firstName: 'Proche', isOwner: !isOwner },
  ]
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SharedGoals
        userId={ME}
        familyId={FAMILY_ID}
        members={members}
        isOwner={isOwner}
        isPremium={isPremium}
        today={today}
        ramadan={RAMADAN}
      />
    </QueryClientProvider>,
  )
}

const showAll = async () => fireEvent.click(await screen.findByRole('radio', { name: 'Toutes les parts' }))
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent?.replace(/\s+/g, ' ').trim())
const box = (name: RegExp) => screen.findByRole<HTMLInputElement>('checkbox', { name })
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
const writes = (method: string) => answer.mock.calls.filter(([request]) => request.startsWith(method))

test('montre à qui est chaque part et l’avancée du groupe, sans total par personne', async () => {
  goals = [goal([part(1, RELATIVE, true), part(2, RELATIVE), part(3, ME), part(4, null, true)])]
  open()
  await showAll()
  expect(rows()).toEqual([
    expect.stringMatching(/Juz 1 Lu par Proche/),
    expect.stringMatching(/Juz 2 Pris par Proche/),
    expect.stringMatching(/Juz 3 À moi, pas encore lu/),
    // La personne n'est plus dans le groupe.
    expect.stringMatching(/Juz 4 Lu$/),
    expect.stringMatching(/Juz 5 Libre/),
  ])
  screen.getByText('Le groupe a lu 2 sur 5 juz.')
  screen.getByText('Encore libres : 1.')
  expect(screen.getByRole('progressbar').getAttribute('value')).toBe('2')
})

test('à l’ouverture, montre mes parts si j’en ai, sinon toutes', async () => {
  open()
  await box(/Juz 3/)
  expect(rows()).toHaveLength(1)

  cleanup()
  goals = [goal([part(1, RELATIVE)])]
  open()
  await screen.findByRole('button', { name: 'Prendre Juz 2' })
  expect(rows()).toHaveLength(5)
})

test('prendre une part, puis la cocher et la décocher', async () => {
  goals = [goal()]
  open()
  await press('Prendre Juz 2')
  const checkbox = await box(/Juz 2/)
  await waitFor(() => expect(document.activeElement).toBe(checkbox))
  // La liste ne change pas sous le doigt.
  expect(rows()).toHaveLength(5)
  expect(writes('POST')[0]?.[1]).toEqual({ goal_id: 'objectif', part_number: 2 })

  fireEvent.click(checkbox)
  expect(checkbox.checked).toBe(true)
  await screen.findByText('Le groupe a lu 1 sur 5 juz.')
  // Une part lue ne se rend pas par erreur : il faut d'abord la décocher.
  expect(screen.queryByRole('button', { name: 'Rendre Juz 2' })).toBeNull()

  fireEvent.click(await box(/Juz 2/))
  await screen.findByText('Le groupe a lu 0 sur 5 juz.')
  await screen.findByRole('button', { name: 'Rendre Juz 2' })
})

test('deux personnes prennent la même part : la première la garde, l’autre est prévenue', async () => {
  goals = [goal()]
  open()
  await screen.findByRole('button', { name: 'Prendre Juz 2' })
  goals[0]!.goal_parts.push(part(2, RELATIVE))
  await press('Prendre Juz 2')

  const message = await screen.findByText('Un proche vient de prendre cette part.')
  await waitFor(() => expect(message.closest('li')?.textContent).toContain('Pris par Proche'))
  expect(goals[0]!.goal_parts).toEqual([part(2, RELATIVE)])
})

test('deux clics rapides n’envoient qu’une demande', async () => {
  goals = [goal()]
  open()
  const button = await screen.findByRole('button', { name: 'Prendre Juz 1' })
  fireEvent.click(button)
  fireEvent.click(button)
  await box(/Juz 1/)
  expect(writes('POST')).toHaveLength(1)
})

test('rendre une part la fait sortir de « Mes parts » et le dit', async () => {
  open()
  await press('Rendre Juz 3')
  const message = await screen.findByText('Juz 3 est de nouveau libre. Un proche peut le prendre.')
  expect(document.activeElement).toBe(message)
  screen.getByText(/Aucune part prise/)
  expect(goals[0]!.goal_parts).toHaveLength(2)

  await showAll()
  await press('Prendre Juz 3')
  await box(/Juz 3/)
  expect(screen.queryByText(/est de nouveau libre/)).toBeNull()
})

test('dans toutes les parts, rendre garde le focus sur la même ligne', async () => {
  open()
  await showAll()
  await press('Rendre Juz 3')
  const button = await screen.findByRole('button', { name: 'Prendre Juz 3' })
  await waitFor(() => expect(document.activeElement).toBe(button))
})

test('mauvais réseau : rien ne change, et le message est sous la part', async () => {
  open()
  onWrite = () => failure()
  fireEvent.click(await box(/Juz 3/))
  const message = await screen.findByText(/Ce changement n’est pas confirmé/)
  within(message.closest('li') as HTMLElement).getByRole('checkbox', { name: /Juz 3/ })
  expect((await box(/Juz 3/)).checked).toBe(false)

  onWrite = undefined
  fireEvent.click(await box(/Juz 3/))
  await screen.findByText('Le groupe a lu 2 sur 5 juz.')
  expect(screen.queryByText(/n’est pas confirmé/)).toBeNull()
})

test('réponse perdue après « Prendre » : la part est à moi, sans message d’erreur', async () => {
  goals = [goal()]
  open()
  await screen.findByRole('button', { name: 'Prendre Juz 1' })
  onWrite = (request) => {
    write(request, answer.mock.lastCall?.[1])
    return failure()
  }
  await press('Prendre Juz 1')
  await box(/Juz 1/)
  await waitFor(() => expect(screen.queryByText(/n’est pas confirmé|vient de prendre/)).toBeNull())
})

test('les changements des proches arrivent seuls', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  open()
  await screen.findByText('Le groupe a lu 1 sur 5 juz.')
  goals[0]!.goal_parts[1]!.completed_at = '2027-02-10T18:00:00+00:00'
  await act(() => vi.advanceTimersByTimeAsync(30_000))
  await screen.findByText('Le groupe a lu 2 sur 5 juz.')
})

test('quand tout est lu, le dit pour le groupe', async () => {
  goals = [goal([part(1, ME, true), part(2, RELATIVE, true)], { target: 2 })]
  open()
  await screen.findByText('Tout est lu. L’objectif du groupe est terminé.')
  screen.getByText('Tout est réparti.')
})

test('sans objectif, le propriétaire en crée un, tel que proposé', async () => {
  goals = []
  open({ isOwner: true, today: '2027-01-15' })
  await press('Créer l’objectif')
  const notice = await screen.findByText('L’objectif est créé.')
  expect(document.activeElement).toBe(notice)
  expect(writes('POST')[0]?.[1]).toEqual({
    id: expect.any(String) as unknown,
    family_id: FAMILY_ID,
    type: 'juz',
    title: 'Finir le Coran',
    target: 30,
    start_date: RAMADAN.start,
    end_date: RAMADAN.end,
  })
  expect(rows()).toHaveLength(30)
  expect(screen.queryByRole('button', { name: 'Créer l’objectif' })).toBeNull()
})

test('coupure pendant la création : réessayer n’en crée pas deux', async () => {
  goals = []
  open({ isOwner: true })
  onWrite = () => failure()
  await press('Créer l’objectif')
  await screen.findByText(/L’enregistrement n’est pas confirmé/)
  onWrite = undefined
  await press('Créer l’objectif')
  await screen.findByText('L’objectif est créé.')
  const sent = writes('POST').map(([, body]) => (body as SharedGoal).id)
  expect(sent).toHaveLength(2)
  expect(new Set(sent).size).toBe(1)
})

test('sans objectif, un membre sait qui peut le créer', async () => {
  goals = []
  open()
  await screen.findByText('Pas encore d’objectif commun. Proche peut en créer un.')
  expect(screen.queryByRole('button')).toBeNull()
})

test('seul le propriétaire modifie ou supprime l’objectif', async () => {
  open()
  await box(/Juz 3/)
  expect(screen.queryByText('Modifier ou supprimer')).toBeNull()

  cleanup()
  open({ isOwner: true })
  await screen.findByText('Modifier ou supprimer')
  fireEvent.change(screen.getByLabelText('Nom de l’objectif'), { target: { value: 'Autre exemple' } })
  await press('Enregistrer les changements')
  await screen.findByRole('heading', { name: 'Autre exemple' })
  await screen.findByText('L’objectif est modifié.')
  expect(goals[0]!.goal_parts).toHaveLength(3)

  await press('Supprimer définitivement')
  await screen.findByText('L’objectif est supprimé.')
  expect(goals).toEqual([])
  await screen.findByRole('button', { name: 'Créer l’objectif' })
})

/** Après un essai : le deuxième objectif est encore là. */
const twoGoals = () => [
  goal([part(1, RELATIVE, true)]),
  goal([part(2, ME)], { id: 'deuxieme', title: 'Autre exemple', is_active: false }),
]
const section = (name: string) => within(screen.getByRole('region', { name }))

test('avec le Premium, le propriétaire ajoute un deuxième objectif, à nommer', async () => {
  isPremium = true
  open({ isOwner: true })
  await press('Ajouter un objectif commun')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Nouvel objectif commun' }))
  const name = screen.getAllByLabelText<HTMLInputElement>('Nom de l’objectif').at(-1)!
  expect(name.value).toBe('')
  fireEvent.change(name, { target: { value: 'Autre exemple' } })
  await press('Créer l’objectif')

  await screen.findByText('L’objectif est créé.')
  expect(goals.map(({ title }) => title)).toEqual(['Lecture exemple', 'Autre exemple'])
  // Les deux s'utilisent, chacun avec ses parts.
  fireEvent.click(section('Autre exemple').getByRole('button', { name: 'Prendre Juz 1' }))
  await section('Autre exemple').findByRole('checkbox', { name: /Juz 1/ })
  expect(goals.map(({ goal_parts }) => goal_parts.length)).toEqual([3, 1])
  screen.getByRole('button', { name: 'Ajouter un objectif commun' })
})

test('sans Premium, un seul objectif : rien pour en ajouter un autre', async () => {
  open({ isOwner: true })
  await box(/Juz 3/)
  expect(screen.queryByRole('button', { name: 'Ajouter un objectif commun' })).toBeNull()

  cleanup()
  isPremium = true
  open()
  await box(/Juz 3/)
  expect(screen.queryByRole('button', { name: 'Ajouter un objectif commun' })).toBeNull()
})

test('après l’essai, le propriétaire choisit l’objectif modifiable', async () => {
  goals = twoGoals()
  open({ isOwner: true })
  await screen.findByText('Lecture seule.')
  const other = section('Autre exemple')
  // Tout reste lisible, mais rien ne se change.
  expect(other.getByRole('listitem').textContent).toMatch(/Juz 2 À moi, pas encore lu/)
  expect(other.queryByRole('checkbox')).toBeNull()
  expect(other.queryByText('Modifier ou supprimer')).toBeNull()
  section('Lecture exemple').getByText('Modifier ou supprimer')

  fireEvent.click(other.getByRole('button', { name: 'Garder celui-ci modifiable' }))
  const notice = await screen.findByText(/Autre exemple.*est maintenant l’objectif modifiable/)
  expect(document.activeElement).toBe(notice)
  section('Autre exemple').getByRole('checkbox', { name: /Juz 2/ })
  section('Lecture exemple').getByText('Lecture seule.')
  expect(goals.map(({ goal_parts }) => goal_parts.length)).toEqual([1, 1])
})

test('après l’essai, un membre sait qui peut choisir', async () => {
  goals = twoGoals()
  open()
  await screen.findByText('Proche peut choisir cet objectif à la place de l’autre.')
  expect(screen.queryByRole('button', { name: 'Garder celui-ci modifiable' })).toBeNull()
})

test('mauvais réseau pendant le choix : rien ne change, et on peut réessayer', async () => {
  goals = twoGoals()
  open({ isOwner: true })
  onWrite = () => failure()
  await press('Garder celui-ci modifiable')
  await screen.findByText(/Le choix n’est pas confirmé/)
  section('Autre exemple').getByText('Lecture seule.')

  onWrite = undefined
  await press('Garder celui-ci modifiable')
  await screen.findByText(/est maintenant l’objectif modifiable/)
})

test('le retour du Premium rend tous les objectifs modifiables', async () => {
  goals = twoGoals()
  isPremium = true
  open({ isOwner: true })
  await screen.findByRole('heading', { name: 'Autre exemple' })
  expect(screen.queryByText('Lecture seule.')).toBeNull()
  expect(screen.getAllByText('Modifier ou supprimer')).toHaveLength(2)
})

test('si l’objectif modifiable est supprimé, le propriétaire choisit un autre ou en crée un', async () => {
  goals = twoGoals().slice(1)
  open({ isOwner: true })
  await screen.findByRole('button', { name: 'Garder celui-ci modifiable' })
  await press('Ajouter un objectif commun')
  fireEvent.change(screen.getByLabelText('Nom de l’objectif'), { target: { value: 'Nouvel exemple' } })
  await press('Créer l’objectif')
  await screen.findByText('L’objectif est créé.')
  expect(goals.map(({ is_active }) => is_active)).toEqual([false, true])
})

test('réduire sous une part déjà prise est refusé, avec la raison', async () => {
  open({ isOwner: true })
  onWrite = () => failure('PART_TAKEN', 400)
  await press('Enregistrer les changements')
  await screen.findByText(/Une part au-delà de ce nombre est déjà prise/)
  expect(answer.mock.calls.some(([request]) => request.startsWith(`PATCH ${GOALS}`))).toBe(true)
})

test('après une panne, permet de réessayer', async () => {
  answer.mockImplementationOnce(() => failure())
  open()
  await screen.findByText('Impossible de lire l’objectif commun pour le moment.')
  await press('Réessayer')
  await box(/Juz 3/)
})
