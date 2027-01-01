import { QueryClientProvider } from '@tanstack/react-query'
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { createQueryClient } from '../../lib/queryClient'
import { AccountSection } from './AccountSection'

const auth = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn<(code: string) => Promise<unknown>>(),
  getSession: vi.fn<() => Promise<unknown>>(),
  signInWithOAuth: vi.fn<(options: unknown) => Promise<unknown>>(),
  signOut: vi.fn<(options: unknown) => Promise<unknown>>(),
}))
vi.mock('../../lib/supabase', () => ({ getSupabase: () => ({ auth }) }))

// L'accord est testé à part, dans ProfileSection.test.tsx.
const profile = vi.hoisted(() => ({
  readProfile: vi.fn<(userId: string) => Promise<unknown>>(),
  refuseConsent: vi.fn<() => Promise<void>>(),
  deleteAccount: vi.fn<() => Promise<void>>(),
}))
vi.mock('./profile', () => profile)

const signedOut = { data: { session: null }, error: null }
const user = { id: 'exemple-1', email: 'exemple@exemple.test' }
const signedIn = { data: { session: { user } }, error: null }
const failure = (error: Error) => ({ data: { session: null }, error })

const INSTAGRAM = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 385.0.0.0'

beforeEach(() => {
  vi.resetAllMocks()
  auth.getSession.mockResolvedValue(signedOut)
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  auth.signOut.mockResolvedValue({ error: null })
  profile.readProfile.mockResolvedValue({ firstName: 'Exemple', hasConsent: true })
  profile.refuseConsent.mockResolvedValue()
  profile.deleteAccount.mockResolvedValue()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'clipboard')
})

function open(path = '/reglages') {
  window.history.replaceState(null, '', path)
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <AccountSection />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const signInButton = () => screen.findByRole('button', { name: 'Se connecter avec Google' })

test('sans compte, propose Google et demande de revenir aux réglages', async () => {
  open()
  fireEvent.click(await signInButton())

  await waitFor(() =>
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/reglages` },
    }),
  )
  expect(screen.getByText('Les horaires et le contenu du jour sont disponibles sans compte.')).toBeTruthy()
  expect(screen.queryByText(/n’a pas/)).toBeNull()
})

test('hors ligne, prévient au lieu de quitter l’application', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  open()
  fireEvent.click(await signInButton())

  await screen.findByText('La connexion n’a pas pu commencer.', { exact: false })
  expect(auth.signInWithOAuth).not.toHaveBeenCalled()
})

test('connecté, montre le compte puis déconnecte cet appareil seulement', async () => {
  auth.getSession.mockResolvedValue(signedIn)
  open()
  await screen.findByText('exemple@exemple.test')
  auth.getSession.mockResolvedValue(signedOut)
  fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }))

  const message = await screen.findByText('Cet appareil est déconnecté.')
  expect(document.activeElement).toBe(message)
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  expect(screen.queryByText('exemple@exemple.test')).toBeNull()
  await signInButton()
})

test('se déconnecter arrête aussi les notifications, sans dépendre d’elles', async () => {
  const unsubscribe = vi.fn<() => Promise<boolean>>().mockRejectedValue(new Error('Exemple de panne'))
  const registration = { pushManager: { getSubscription: async () => ({ unsubscribe }) } }
  Object.assign(navigator, { serviceWorker: { getRegistration: async () => registration } })
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', {})
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'serviceWorker')
  })
  auth.getSession.mockResolvedValue(signedIn)
  open()
  fireEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }))

  await screen.findByText('Cet appareil est déconnecté.')
  expect(unsubscribe).toHaveBeenCalledOnce()
})

test('refuser l’accord efface le compte, puis propose à nouveau de se connecter', async () => {
  auth.getSession.mockResolvedValue(signedIn)
  profile.readProfile.mockResolvedValue({ firstName: null, hasConsent: false })
  open()
  const refuse = await screen.findByRole('button', { name: 'Refuser et effacer le compte' })
  expect(profile.readProfile).toHaveBeenCalledWith('exemple-1')
  auth.getSession.mockResolvedValue(signedOut)
  fireEvent.click(refuse)

  const message = await screen.findByText('Le compte est effacé.')
  expect(document.activeElement).toBe(message)
  expect(screen.queryByText('exemple@exemple.test')).toBeNull()
  await signInButton()
})

test('supprimer le compte : ouvrir, confirmer, puis proposer à nouveau de se connecter', async () => {
  auth.getSession.mockResolvedValue(signedIn)
  open()
  const summary = await screen.findByText('Supprimer mon compte')
  expect(summary.closest('details')!.open).toBe(false)
  auth.getSession.mockResolvedValue(signedOut)
  const confirm = screen.getByText('Supprimer définitivement')
  fireEvent.click(confirm)
  fireEvent.click(confirm)

  const message = await screen.findByText('Le compte est effacé.')
  expect(document.activeElement).toBe(message)
  expect(profile.deleteAccount).toHaveBeenCalledOnce()
  expect(screen.queryByText('exemple@exemple.test')).toBeNull()
  await signInButton()
})

test('le propriétaire d’un groupe est envoyé vers « Ma famille »', async () => {
  auth.getSession.mockResolvedValue(signedIn)
  profile.deleteAccount.mockRejectedValue(Object.assign(new Error(), { code: 'OWNER_CANNOT_LEAVE' }))
  open()
  fireEvent.click(await screen.findByText('Supprimer définitivement'))
  await screen.findByText(/^Ce compte est propriétaire du groupe familial\./)
  expect(screen.getByText('Ma famille', { selector: 'a' }).getAttribute('href')).toBe('/famille')
  screen.getByText('exemple@exemple.test')
})

test('si la suppression échoue, le dit et garde le compte affiché', async () => {
  auth.getSession.mockResolvedValue(signedIn)
  profile.deleteAccount.mockRejectedValue(new Error('Exemple'))
  open()
  fireEvent.click(await screen.findByText('Supprimer définitivement'))
  await screen.findByText(/^La suppression n’est pas confirmée\./)
  screen.getByText('exemple@exemple.test')
  screen.getByText('Supprimer définitivement')
})

test('sans prénom, un seul bouton efface le compte', async () => {
  auth.getSession.mockResolvedValue(signedIn)
  profile.readProfile.mockResolvedValue({ firstName: null, hasConsent: false })
  open()
  await screen.findByRole('button', { name: 'Refuser et effacer le compte' })
  expect(screen.queryByText('Supprimer mon compte')).toBeNull()
})

test('au retour de Google, termine la connexion puis montre le compte', async () => {
  auth.exchangeCodeForSession.mockImplementation(async () => {
    auth.getSession.mockResolvedValue(signedIn)
  })
  open('/reglages?code=exemple')

  const account = await screen.findByText('exemple@exemple.test')
  expect(document.activeElement).toBe(account.parentElement)
  expect(window.location.search).toBe('')
  expect(auth.exchangeCodeForSession.mock.calls).toEqual([['exemple']])
})

test('changer d’écran juste après Google ne perd pas la connexion', async () => {
  open('/reglages?code=exemple')
  window.history.replaceState(null, '', '/famille')
  await waitFor(() => expect(auth.exchangeCodeForSession.mock.calls).toEqual([['exemple']]))
})

test.each(['?error=access_denied&error_description=Exemple', '?code=exemple', '#error=server_error'])(
  'au retour de Google sans connexion (%s), le dit une seule fois',
  async (result) => {
    open(`/reglages${result}`)

    const message = await screen.findByText('La connexion avec Google n’a pas abouti.', { exact: false })
    expect(document.activeElement).toBe(message)
    await signInButton()
    expect(window.location.href).toBe(`${window.location.origin}/reglages`)
  },
)

test('serveur muet et accès expiré : ne dit pas que la personne est déconnectée', async () => {
  auth.getSession.mockResolvedValue(failure(new AuthRetryableFetchError('Failed to fetch', 0)))
  open()
  await screen.findByText('Impossible de vérifier le compte pour le moment.')
  expect(screen.queryByRole('button', { name: 'Se connecter avec Google' })).toBeNull()

  auth.getSession.mockResolvedValue(signedIn)
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByText('exemple@exemple.test')
})

test('accès retiré par le serveur : propose de se reconnecter', async () => {
  const refusal = new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found')
  auth.getSession.mockResolvedValue(failure(refusal))
  open()
  await signInButton()
})

test('dans Instagram, propose Safari ou Chrome à la place de Google', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(INSTAGRAM)
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  open()

  await screen.findByText('Pour se connecter, ouvrir cette page dans Safari ou Chrome.')
  expect(screen.queryByRole('button', { name: 'Se connecter avec Google' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Copier le lien' }))
  await screen.findByText('Lien copié.', { exact: false })
  expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/reglages`)
})

test('si la copie est refusée, affiche l’adresse', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(INSTAGRAM)
  open()
  fireEvent.click(await screen.findByRole('button', { name: 'Copier le lien' }))
  await screen.findByText(`Adresse à recopier : ${window.location.origin}/reglages`)
})
