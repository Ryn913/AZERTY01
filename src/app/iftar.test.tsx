import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'

// Ce que les écrans du planning et des courses disent selon le groupe et le Premium. La base est remplacée.

const USER_ID = 'exemple-1'
const session = vi.hoisted(() => ({ readAccount: vi.fn<() => Promise<unknown>>() }))
const profile = vi.hoisted(() => ({ readProfile: vi.fn<() => Promise<unknown>>() }))
const family = vi.hoisted(() => ({ readFamily: vi.fn<() => Promise<unknown>>() }))
const premium = vi.hoisted(() => ({ readPremium: vi.fn<() => Promise<unknown>>() }))
const meals = vi.hoisted(() => ({ readMeals: vi.fn<() => Promise<unknown>>() }))
const shopping = vi.hoisted(() => ({ readItems: vi.fn<() => Promise<unknown>>() }))
vi.mock('../features/account/session', () => session)
vi.mock('../features/account/profile', () => profile)
vi.mock('../features/family/family', () => family)
vi.mock('../features/billing/premium', () => premium)
vi.mock('../features/iftar/meals', () => meals)
vi.mock('../features/iftar/shopping', () => shopping)

const ownedBy = (ownerId: string) => ({
  id: 'groupe',
  name: 'Famille Exemple',
  members: [USER_ID, 'exemple-2'].map((id) => ({ id, firstName: id, isOwner: id === ownerId })),
})

beforeEach(() => {
  session.readAccount.mockResolvedValue({ id: USER_ID, email: 'exemple@exemple.test' })
  profile.readProfile.mockResolvedValue({ firstName: 'Exemple', hasConsent: true })
  family.readFamily.mockResolvedValue(ownedBy(USER_ID))
  premium.readPremium.mockResolvedValue({ status: 'TRIAL', endsAt: new Date('2027-02-15T12:00:00Z') })
  meals.readMeals.mockResolvedValue([])
  shopping.readItems.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const open = (path = '/iftar') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
const editButtons = () => screen.queryAllByRole('button', { name: /^Prévoir/ })

test('pendant l’essai, chaque membre peut remplir le planning', async () => {
  family.readFamily.mockResolvedValue(ownedBy('exemple-2'))
  open()
  await screen.findByLabelText('Semaine')
  expect(editButtons().length).toBeGreaterThan(0)
  expect(screen.queryByText(/Premium/)).toBeNull()
})

test('sans groupe, mène à « Ma famille » sans rien demander d’autre à la base', async () => {
  family.readFamily.mockResolvedValue(null)
  open()
  const link = await screen.findByRole('link', { name: /Ouvrir.*Ma famille/ })
  expect(link.getAttribute('href')).toBe('/famille')
  expect(premium.readPremium).not.toHaveBeenCalled()
  expect(meals.readMeals).not.toHaveBeenCalled()
})

test('sans Premium, dit au propriétaire où est l’essai, et au membre qui peut le commencer', async () => {
  premium.readPremium.mockResolvedValue({ status: 'FREE' })
  open()
  await screen.findByText(/L’essai gratuit est dans/)
  await screen.findByLabelText('Semaine')
  expect(editButtons()).toEqual([])

  cleanup()
  family.readFamily.mockResolvedValue(ownedBy('exemple-2'))
  open()
  await screen.findByText(/Seul le propriétaire du groupe peut commencer l’essai gratuit/)
})

test('si l’état Premium ne se lit pas, le dit et permet de réessayer', async () => {
  premium.readPremium.mockRejectedValueOnce(new Error('Exemple de panne'))
  open()
  await screen.findByText('Impossible de lire le groupe pour le moment.')
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByLabelText('Semaine')
})

test('les courses suivent les mêmes règles que le planning', async () => {
  open('/courses')
  await screen.findByLabelText('Ajouter un article')

  cleanup()
  premium.readPremium.mockResolvedValue({ status: 'TRIAL_ENDED', endsAt: new Date('2026-12-01T12:00:00Z') })
  open('/courses')
  await screen.findByText(/On peut encore lire la liste, mais plus rien changer/)
  await screen.findByText('La liste est vide.')
  expect(screen.queryByLabelText('Ajouter un article')).toBeNull()
})
