import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'

// Un objectif commun est gratuit : il faut un groupe, mais pas le Premium. La base est remplacée.

const USER_ID = 'exemple-1'
const session = vi.hoisted(() => ({ readAccount: vi.fn<() => Promise<unknown>>() }))
const profile = vi.hoisted(() => ({ readProfile: vi.fn<() => Promise<unknown>>() }))
const family = vi.hoisted(() => ({ readFamily: vi.fn<() => Promise<unknown>>() }))
const premium = vi.hoisted(() => ({ readPremium: vi.fn<() => Promise<unknown>>() }))
const goals = vi.hoisted(() => ({ readSharedGoals: vi.fn<(familyId: string) => Promise<unknown>>() }))
vi.mock('../features/account/session', () => session)
vi.mock('../features/account/profile', () => profile)
vi.mock('../features/family/family', () => family)
vi.mock('../features/billing/premium', () => premium)
vi.mock('../features/goals/sharedGoalsData', () => goals)

beforeEach(() => {
  session.readAccount.mockResolvedValue({ id: USER_ID, email: 'exemple@exemple.test' })
  profile.readProfile.mockResolvedValue({ firstName: 'Exemple', hasConsent: true })
  premium.readPremium.mockResolvedValue({ status: 'FREE' })
  goals.readSharedGoals.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
const group = {
  id: 'groupe',
  name: 'Famille Exemple',
  members: [{ id: USER_ID, firstName: 'Exemple', isOwner: true }],
}

test('sans groupe, mène à « Ma famille » sans lire d’objectif', async () => {
  family.readFamily.mockResolvedValue(null)
  open('/objectif-commun')
  const link = await screen.findByRole('link', { name: /Ouvrir.*Ma famille/ })
  expect(link.getAttribute('href')).toBe('/famille')
  expect(goals.readSharedGoals).not.toHaveBeenCalled()
})

test('sans Premium, le propriétaire peut créer l’objectif de son groupe', async () => {
  family.readFamily.mockResolvedValue(group)
  open('/objectif-commun')
  await screen.findByRole('button', { name: 'Créer l’objectif' })
  expect(goals.readSharedGoals).toHaveBeenCalledWith('groupe')
  expect(screen.queryByText(/Premium/)).toBeNull()
})

test('plusieurs objectifs seulement pendant l’essai', async () => {
  family.readFamily.mockResolvedValue(group)
  const goal = { id: 'a', type: 'juz', title: 'Exemple', target: 30, start_date: '2027-02-08', end_date: '2027-03-09' }
  goals.readSharedGoals.mockResolvedValue([{ ...goal, is_active: true, goal_parts: [] }])
  premium.readPremium.mockResolvedValue({ status: 'TRIAL', endsAt: new Date('2027-02-15T12:00:00Z') })
  open('/objectif-commun')
  await screen.findByRole('button', { name: 'Ajouter un objectif commun' })

  cleanup()
  premium.readPremium.mockResolvedValue({ status: 'TRIAL_ENDED', endsAt: new Date('2026-12-01T12:00:00Z') })
  open('/objectif-commun')
  await screen.findByRole('heading', { name: 'Exemple' })
  expect(screen.queryByRole('button', { name: 'Ajouter un objectif commun' })).toBeNull()
})

test('« Ma famille » mène à l’objectif commun', async () => {
  family.readFamily.mockResolvedValue(group)
  open('/famille')
  const link = await screen.findByRole('link', { name: 'Ouvrir l’objectif commun' })
  expect(link.getAttribute('href')).toBe('/objectif-commun')
})
