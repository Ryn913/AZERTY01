import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../lib/queryClient'
import { AccountGate } from './AccountGate'

const session = vi.hoisted(() => ({ readAccount: vi.fn<() => Promise<unknown>>() }))
const profile = vi.hoisted(() => ({ readProfile: vi.fn<(userId: string) => Promise<unknown>>() }))
vi.mock('../features/account/session', () => session)
vi.mock('../features/account/profile', () => profile)

beforeEach(() => {
  vi.resetAllMocks()
  session.readAccount.mockResolvedValue({ id: 'exemple-1', email: 'exemple@exemple.test' })
  profile.readProfile.mockResolvedValue({ firstName: 'Exemple', hasConsent: true })
})
afterEach(cleanup)

function open() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <AccountGate intro={<p>À quoi sert cet écran</p>}>{(userId) => <p>Écran de {userId}</p>}</AccountGate>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('avec un accord, montre l’écran', async () => {
  open()
  await screen.findByText('Écran de exemple-1')
  expect(screen.queryByText('À quoi sert cet écran')).toBeNull()
})

test.each([
  ['sans compte', 'Se connecter', () => session.readAccount.mockResolvedValue(null)],
  [
    'sans accord',
    'Continuer',
    () => profile.readProfile.mockResolvedValue({ firstName: 'Exemple', hasConsent: false }),
  ],
])('%s, explique et mène au compte', async (_case, label, prepare) => {
  prepare()
  open()
  const link = await screen.findByRole('link', { name: label })
  expect(link.getAttribute('href')).toBe('/reglages#compte')
  screen.getByText('À quoi sert cet écran')
  expect(screen.queryByText(/Écran de/)).toBeNull()
})

test.each([
  ['du compte', session.readAccount],
  ['de l’accord', profile.readProfile],
])('si la lecture %s échoue, ne montre rien et permet de réessayer', async (_case, read) => {
  read.mockRejectedValueOnce(new Error('Exemple de panne'))
  open()
  const retry = await screen.findByRole('button', { name: 'Réessayer' })
  expect(screen.queryByText(/Écran de/)).toBeNull()
  fireEvent.click(retry)
  await screen.findByText('Écran de exemple-1')
})
