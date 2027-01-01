import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import { InvitationSection } from './InvitationSection'
import { loadInvitation, readToken, saveInvitation } from './pendingInvitation'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const PREVIEW = 'POST /rest/v1/rpc/preview_invitation'
const ACCEPT = 'POST /rest/v1/rpc/accept_invitation'
const TOKEN = 'a1'.repeat(16)
const invitation = { family_name: 'Famille Exemple', invited_by: 'Exemple 1' }
const guest = { id: '00000000-0000-0000-0000-000000000002', firstName: 'Exemple 2' }

let base: Record<string, () => unknown>

beforeEach(() => {
  base = { [PREVIEW]: () => invitation, [ACCEPT]: () => ({ family_id: 'exemple' }) }
  answer.mockImplementation((request) => base[request]?.())
  saveInvitation(TOKEN)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

function open(props: Partial<ComponentProps<typeof InvitationSection>> = {}) {
  const queryClient = createQueryClient()
  const page = (more = {}) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <InvitationSection token={TOKEN} guest={guest} {...props} {...more}>
          <p>Compte</p>
        </InvitationSection>
      </MemoryRouter>
    </QueryClientProvider>
  )
  const { rerender } = render(page())
  return { queryClient, change: (more: typeof props) => rerender(page(more)) }
}

const text = () => document.body.textContent
const join = async () => fireEvent.click(await screen.findByRole('button', { name: 'Rejoindre le groupe' }))

test('seul un vrai jeton est lu dans l’adresse', () => {
  expect(readToken(`#${TOKEN}`)).toBe(TOKEN)
  for (const hash of ['', '#', '#compte', `#${TOKEN}0`, `#${TOKEN.toUpperCase()}`, '#error=server_error']) {
    expect(readToken(hash)).toBeNull()
  }
})

test('sans compte : montre le groupe et qui invite, puis de quoi se connecter', async () => {
  open({ guest: null })
  await screen.findByText('Exemple 1')
  expect(text()).toBe(
    'Exemple 1 invite à rejoindre le groupe Famille Exemple.Pour le rejoindre, il reste l’étape ci-dessous.Compte',
  )
  expect(answer.mock.calls).toEqual([[PREVIEW, { token: TOKEN }]])
  expect(loadInvitation()).toBe(TOKEN)
})

test('une fois l’accord donné, le focus va à la dernière étape', async () => {
  const { change } = open({ guest: null })
  await screen.findByText('Exemple 1')
  change({ guest })
  expect(document.activeElement?.textContent).toBe('Les membres du groupe verront le prénom Exemple 2.')
  expect(screen.queryByText('Compte')).toBeNull()
})

test('rejoindre le groupe, même avec un double clic', async () => {
  open()
  const button = await screen.findByRole('button', { name: 'Rejoindre le groupe' })
  fireEvent.click(button)
  fireEvent.click(button)

  await waitFor(() => expect(document.activeElement?.textContent).toBe('Bienvenue dans le groupe Famille Exemple.'))
  expect(screen.getByRole('link', { name: 'Voir le groupe' }).getAttribute('href')).toBe('/famille')
  expect(answer.mock.calls.filter(([request]) => request === ACCEPT)).toEqual([[ACCEPT, { token: TOKEN }]])
  expect(loadInvitation()).toBeNull()
})

test.each([
  ['FAMILY_FULL', /Ce groupe est complet/, '/'],
  ['ALREADY_IN_FAMILY', /Ce compte a déjà un groupe/, '/famille'],
  ['INVITATION_INVALID', /n’est pas valable ou a expiré/, '/'],
])('refus au moment de rejoindre (%s) : un message clair', async (code, message, next) => {
  base[ACCEPT] = () => failure(code, 400)
  open()
  await join()
  const refusal = await screen.findByText(message)
  expect(document.activeElement).toBe(refusal)
  expect(screen.getByRole('link').getAttribute('href')).toBe(next)
  expect(screen.queryByRole('button')).toBeNull()
  expect(loadInvitation()).toBeNull()
})

test.each([
  ['INVITATION_INVALID', /n’est pas valable ou a expiré/],
  ['TOO_MANY_ATTEMPTS', /Réessayer dans une heure/],
])('lien refusé (%s) : ne propose pas de se connecter', async (code, message) => {
  base[PREVIEW] = () => failure(code, 400)
  open({ guest: null })
  await screen.findByText(message)
  expect(screen.queryByText('Compte')).toBeNull()
  expect(loadInvitation()).toBeNull()

  // Revenir dans l'application ne redemande pas un lien refusé : 10 refus bloquent pendant une heure.
  window.dispatchEvent(new Event('visibilitychange'))
  await Promise.resolve()
  expect(answer).toHaveBeenCalledOnce()
})

test('adresse sans invitation : le dit, sans rien demander à la base', async () => {
  open({ token: null })
  await screen.findByText(/n’est pas valable ou a expiré/)
  expect(answer).not.toHaveBeenCalled()
})

test('coupure pendant la lecture : permet de réessayer et garde l’invitation', async () => {
  base[PREVIEW] = failure
  open()
  await screen.findByText('Impossible de lire l’invitation pour le moment.')
  expect(loadInvitation()).toBe(TOKEN)
  base[PREVIEW] = () => invitation
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByText('Famille Exemple')
})

test('coupure, ou accord retiré ailleurs : relit le compte et permet de réessayer', async () => {
  base[ACCEPT] = () => failure('CONSENT_REQUIRED', 400)
  const { queryClient } = open()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  await join()
  await screen.findByText(/L’arrivée dans le groupe n’est pas confirmée/)
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['personal', guest.id] })
  expect(loadInvitation()).toBe(TOKEN)

  base[ACCEPT] = () => ({ family_id: 'exemple' })
  await join()
  await screen.findByText(/^Bienvenue/)
})
