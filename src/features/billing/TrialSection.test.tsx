import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import { premiumState } from './premium'
import { TrialSection } from './TrialSection'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const USER_ID = '00000000-0000-0000-0000-000000000001'
const FAMILY_ID = 'ffffffff-0000-0000-0000-000000000000'
const READ = 'GET /rest/v1/families?select=trial_ends_at'
const START = 'POST /rest/v1/rpc/start_trial'
const DAY = 24 * 60 * 60_000
const inDays = (days: number) => new Date(Date.now() + days * DAY)
const day = (date: Date) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(date)

/** Ce que la base répond. Une fonction peut simuler une panne. */
let base: Record<string, () => unknown>
const trialEndsOn = (date: Date | null) => () => [{ trial_ends_at: date?.toISOString() ?? null }]

beforeEach(() => {
  base = { [READ]: trialEndsOn(null) }
  answer.mockImplementation((request) => base[request]?.())
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function open(isOwner = true) {
  const queryClient = createQueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <TrialSection userId={USER_ID} familyId={FAMILY_ID} isOwner={isOwner} />
    </QueryClientProvider>,
  )
  return queryClient
}
const startButton = () => screen.findByRole('button', { name: 'Commencer l’essai' })
const starts = () => answer.mock.calls.filter(([request]) => request === START)

test('état du groupe : jamais essayé, essai en cours, puis terminé à la seconde près', () => {
  const end = new Date('2027-02-15T12:00:00Z')
  const at = (time: string) => new Date(`2027-02-15T${time}Z`)
  expect(premiumState(null, at('11:59:59'))).toEqual({ status: 'FREE' })
  expect(premiumState(end, at('11:59:59'))).toEqual({ status: 'TRIAL', endsAt: end })
  expect(premiumState(end, at('12:00:00'))).toEqual({ status: 'TRIAL_ENDED', endsAt: end })
})

test('le propriétaire commence l’essai, et voit sa date de fin', async () => {
  const end = inDays(7)
  base[START] = () => end.toISOString()
  open()
  const button = await startButton()
  screen.getByText(/Sans carte bancaire/)
  fireEvent.click(button)
  fireEvent.click(button)

  const message = await screen.findByText('L’essai a commencé.')
  expect(document.activeElement).toBe(message)
  screen.getByText(new RegExp(day(end)))
  screen.getByText(/Rien ne sera prélevé ni effacé/)
  expect(screen.queryByRole('button')).toBeNull()
  expect(starts()).toEqual([[START, { family_id: FAMILY_ID }]])
})

test('essai déjà utilisé avec un autre groupe : le dit et retire le bouton', async () => {
  base[START] = () => failure('TRIAL_USED', 400)
  open()
  fireEvent.click(await startButton())
  const message = await screen.findByText('L’essai gratuit a déjà été utilisé avec un autre groupe.')
  expect(document.activeElement).toBe(message)
  expect(screen.queryByRole('button')).toBeNull()
})

test('commencé sur un autre appareil : affiche l’essai en cours', async () => {
  base[START] = () => {
    base[READ] = trialEndsOn(inDays(6))
    return failure('TRIAL_USED', 400)
  }
  open()
  fireEvent.click(await startButton())
  await screen.findByText(/Il dure jusqu’au/)
})

test('coupure : permet de réessayer, et relit les données', async () => {
  base[START] = failure
  const queryClient = open()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  fireEvent.click(await startButton())
  await screen.findByText(/Le début de l’essai n’est pas confirmé/)
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['personal', USER_ID] })

  base[START] = () => inDays(7).toISOString()
  fireEvent.click(await startButton())
  await screen.findByText('L’essai a commencé.')
})

test('sans réseau : le dit sans attendre la relecture', async () => {
  base[START] = () => {
    base[READ] = () => new Promise(() => undefined)
    return failure()
  }
  open()
  fireEvent.click(await startButton())
  await screen.findByText(/Le début de l’essai n’est pas confirmé/)
})

test('coupure après le début de l’essai : il apparaît quand même', async () => {
  base[START] = () => {
    base[READ] = trialEndsOn(inDays(7))
    return failure()
  }
  open()
  fireEvent.click(await startButton())
  await screen.findByText(/Il dure jusqu’au/)
  expect(screen.queryByText(/n’est pas confirmé/)).toBeNull()
})

test('un essai terminé le dit, sans rien proposer', async () => {
  const end = inDays(-1)
  base[READ] = trialEndsOn(end)
  open()
  const text = await screen.findByText(/Il a pris fin le/)
  expect(text.textContent).toContain(day(end))
  expect(text.textContent).toContain('Rien n’a été prélevé ni effacé.')
  expect(screen.queryByRole('button')).toBeNull()
})

test('un simple membre voit la fin de l’essai, jamais le bouton', async () => {
  const queryClient = open(false)
  await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  expect(answer).toHaveBeenCalledOnce()
  expect(document.body.textContent).toBe('')

  cleanup()
  base[READ] = trialEndsOn(inDays(3))
  open(false)
  await screen.findByText(/Il dure jusqu’au/)
  expect(screen.queryByRole('button')).toBeNull()
})

test('si la base ne répond pas, le dit sans bloquer le reste', async () => {
  base[READ] = failure
  open()
  await screen.findByText('Impossible de voir l’essai gratuit pour le moment.')
})
