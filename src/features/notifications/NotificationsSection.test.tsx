import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import { NotificationsSection } from './NotificationsSection'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const LIST = 'GET /rest/v1/push_subscriptions?select=id,endpoint'
const SAVE = 'POST /rest/v1/rpc/save_push_subscription'
const REMOVE = 'DELETE /rest/v1/push_subscriptions?id=eq.7'
const KEY = 'GET /functions/v1/notifications'
const TEST = 'POST /functions/v1/notifications'
const endpoint = 'https://fcm.googleapis.com/fcm/send/exemple'

/** Le faux téléphone, et les appareils connus de la base. */
let subscription: { endpoint: string; toJSON: () => object; unsubscribe: () => Promise<boolean> } | null
let rows: { id: number; endpoint: string }[]
const phone = { permission: 'default', requestPermission: vi.fn<() => Promise<NotificationPermission>>() }
const subscribe = vi.fn<(options: PushSubscriptionOptionsInit) => Promise<unknown>>()

const createSubscription = () => ({
  endpoint,
  toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'exemple-p', auth: 'exemple-a' } }),
  unsubscribe: async () => {
    subscription = null
    return true
  },
})

beforeEach(() => {
  subscription = null
  rows = []
  phone.permission = 'default'
  phone.requestPermission.mockImplementation(async () => (phone.permission = 'granted'))
  subscribe.mockImplementation(async () => (subscription = createSubscription()))
  answer.mockImplementation((request) => {
    if (request === LIST) return rows
    if (request === KEY) return { publicKey: 'exemple-cle' }
    if (request === SAVE) rows = [{ id: 7, endpoint }]
    if (request === REMOVE) rows = []
    return request === TEST ? { sent: true } : undefined
  })
  const registration = { pushManager: { subscribe, getSubscription: async () => subscription } }
  Object.assign(navigator, {
    serviceWorker: { ready: Promise.resolve(registration), getRegistration: async () => registration },
  })
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', phone)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

const open = () =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={createQueryClient()}>
        <NotificationsSection userId="exemple-1" />
      </QueryClientProvider>
    </MemoryRouter>,
  )
const button = (name: string) => screen.findByRole('button', { name })
const press = async (name: string) => fireEvent.click(await button(name))
const requests = () => answer.mock.calls.map(([request]) => request)

function startActive() {
  phone.permission = 'granted'
  subscription = createSubscription()
  rows = [{ id: 7, endpoint }]
}

test('explique d’abord, demande ensuite, puis inscrit l’appareil', async () => {
  open()
  const activate = await button('Activer les notifications')
  expect(screen.getByText(/le téléphone demande une autorisation/)).toBeTruthy()
  expect(phone.requestPermission).not.toHaveBeenCalled()

  fireEvent.click(activate)
  // Pendant l'appui, sans aucune attente : un iPhone l'exige.
  expect(phone.requestPermission).toHaveBeenCalledOnce()
  fireEvent.click(activate)

  const message = await screen.findByText('Cet appareil reçoit les notifications.')
  expect(document.activeElement).toBe(message)
  expect(subscribe).toHaveBeenCalledExactlyOnceWith({
    userVisibleOnly: true,
    applicationServerKey: 'exemple-cle',
  })
  expect(answer).toHaveBeenCalledWith(SAVE, { endpoint, public_key: 'exemple-p', auth_key: 'exemple-a' })
})

test('autorisation refusée, puis redonnée dans les réglages du téléphone', async () => {
  phone.requestPermission.mockImplementation(async () => (phone.permission = 'denied'))
  open()
  await press('Activer les notifications')
  const message = await screen.findByText('Les notifications sont bloquées.')
  expect(document.activeElement).toBe(message)
  expect(screen.queryByRole('button')).toBeNull()
  expect(requests()).toEqual([])

  phone.permission = 'default'
  fireEvent(document, new Event('visibilitychange', { bubbles: true }))
  expect(await button('Activer les notifications')).toBeTruthy()
})

test('question du téléphone fermée sans réponse : on peut réessayer', async () => {
  phone.requestPermission.mockResolvedValue('default')
  open()
  await press('Activer les notifications')
  expect(await screen.findByText(/^L’autorisation n’a pas été donnée/)).toBeTruthy()
  expect(subscribe).not.toHaveBeenCalled()
})

test('envoie un essai à cet appareil', async () => {
  startActive()
  open()
  await press('Envoyer un essai')
  expect(await screen.findByText('L’essai est envoyé.')).toBeTruthy()
  expect(answer).toHaveBeenCalledWith(TEST, { endpoint })
})

test('essai impossible car l’appareil n’est plus inscrit', async () => {
  startActive()
  open()
  await button('Envoyer un essai')
  rows = []
  answer.mockImplementation((request) => (request === LIST ? rows : failure('DEVICE_NOT_FOUND', 404)))
  await press('Envoyer un essai')
  expect(await screen.findByText(/^L’essai n’est pas parti\./)).toBeTruthy()
  expect(await button('Activer les notifications')).toBeTruthy()
})

test('désactive l’appareil, ici et dans la base', async () => {
  startActive()
  open()
  await press('Désactiver')
  const message = await screen.findByText('Cet appareil ne reçoit plus de notifications.')
  expect(document.activeElement).toBe(message)
  expect(subscription).toBeNull()
  expect(rows).toEqual([])
})

test('sans Internet, l’appareil est quand même désinscrit', async () => {
  startActive()
  open()
  await button('Désactiver')
  answer.mockImplementation(() => failure())
  await press('Désactiver')
  expect(await screen.findByText('Cet appareil ne reçoit plus de notifications.')).toBeTruthy()
  expect(subscription).toBeNull()
})

test('appareil inscrit par une autre personne : il faut l’activer pour soi', async () => {
  startActive()
  rows = []
  open()
  await press('Activer les notifications')
  expect(await screen.findByText('Cet appareil reçoit les notifications.')).toBeTruthy()
  expect(rows).toHaveLength(1)
})

test('panne pendant l’activation, puis pendant la lecture', async () => {
  answer.mockImplementation((request) => (request === LIST ? rows : failure()))
  open()
  await press('Activer les notifications')
  expect(await screen.findByText(/^Les notifications n’ont pas pu être activées\./)).toBeTruthy()
  expect(await button('Activer les notifications')).toBeTruthy()

  cleanup()
  startActive()
  answer.mockImplementation(() => failure())
  open()
  expect(await button('Réessayer')).toBeTruthy()
})

test('iPhone sans l’application installée : montre le guide', () => {
  vi.stubGlobal('PushManager', undefined)
  Reflect.deleteProperty(window, 'PushManager')
  open()
  expect(screen.getByRole('link', { name: 'Voir comment faire' }).getAttribute('href')).toBe('/installer')
  expect(requests()).toEqual([])
})
