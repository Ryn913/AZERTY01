import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'

// Le trajet d'une personne invitée, d'un écran à l'autre. Google et la base sont remplacés.

const TOKEN = 'a1'.repeat(16)
const session = vi.hoisted(() => ({
  readAccount: vi.fn<(url: string) => Promise<unknown>>(),
  signInWithGoogle: vi.fn<() => Promise<void>>(),
}))
const profile = vi.hoisted(() => ({
  readProfile: vi.fn<(userId: string) => Promise<unknown>>(),
  giveConsent: vi.fn<(firstName: string) => Promise<void>>(),
}))
const invitation = vi.hoisted(() => ({
  previewInvitation: vi.fn<(token: string) => Promise<unknown>>(),
  acceptInvitation: vi.fn<(token: string) => Promise<string>>(),
}))
vi.mock('../features/account/session', () => session)
vi.mock('../features/account/profile', () => profile)
vi.mock('../features/family/invitation', () => invitation)

beforeEach(() => {
  vi.resetAllMocks()
  // L'écran Réglages charge la liste des villes : inutile ici.
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  session.readAccount.mockResolvedValue(null)
  session.signInWithGoogle.mockResolvedValue()
  profile.readProfile.mockResolvedValue({ firstName: null, hasConsent: false })
  profile.giveConsent.mockResolvedValue()
  invitation.previewInvitation.mockResolvedValue({ familyName: 'Famille Exemple', invitedBy: 'Exemple 1' })
  invitation.acceptInvitation.mockResolvedValue('JOINED')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** Comme une page qui s'ouvre : tout repart de zéro, sauf ce qui est gardé sur l'appareil. */
function openAt(path: string) {
  cleanup()
  window.history.replaceState(null, '', path)
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
}

const pageTitle = () => screen.getByRole('heading', { level: 1 }).textContent

test('invitation, Google, accord, puis arrivée dans le groupe : tout se passe sur le même écran', async () => {
  openAt(`/rejoindre#${TOKEN}`)
  await screen.findByText('Famille Exemple')
  fireEvent.click(await screen.findByRole('button', { name: 'Se connecter avec Google' }))
  await waitFor(() => expect(session.signInWithGoogle).toHaveBeenCalledOnce())

  // Google ramène toujours aux réglages.
  session.readAccount.mockResolvedValue({ id: 'exemple-2', email: 'exemple@exemple.test' })
  openAt('/reglages?code=exemple')
  expect(pageTitle()).toBe('Invitation')
  await screen.findByText('Famille Exemple')
  expect(invitation.previewInvitation.mock.calls).toEqual([[TOKEN], [TOKEN]])
  expect(session.readAccount.mock.lastCall?.[0]).toMatch(/\/rejoindre\?code=exemple$/)

  fireEvent.change(await screen.findByRole('textbox', { name: 'Prénom' }), { target: { value: 'Exemple 2' } })
  screen.getAllByRole('checkbox').forEach((box) => fireEvent.click(box))
  fireEvent.click(screen.getByRole('button', { name: 'Accepter et continuer' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Rejoindre le groupe' }))

  await screen.findByText(/^Bienvenue dans le groupe/)
  expect(window.location.pathname + window.location.search).toBe('/rejoindre')
  expect(invitation.acceptInvitation.mock.calls).toEqual([[TOKEN]])

  // L'invitation est utilisée : une connexion suivante reste dans les réglages.
  openAt('/reglages?code=exemple')
  expect(pageTitle()).toBe('Réglages')
})

test('refuser chez Google ramène aussi à l’invitation, avec un message', async () => {
  openAt(`/rejoindre#${TOKEN}`)
  await screen.findByText('Famille Exemple')

  openAt('/reglages?error=access_denied')
  expect(pageTitle()).toBe('Invitation')
  await screen.findByText(/La connexion avec Google n’a pas abouti/)
  await screen.findByText('Famille Exemple')
})

test('ouvrir les réglages soi-même ne mène pas à l’invitation', async () => {
  openAt(`/rejoindre#${TOKEN}`)
  await screen.findByText('Famille Exemple')
  openAt('/reglages')
  expect(pageTitle()).toBe('Réglages')
})
