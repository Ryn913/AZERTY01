// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { beforeEach, expect, test, vi } from 'vitest'

// public/notifications.js ne passe pas par Vite : il est lancé ici avec un faux téléphone.
const source = await readFile('public/notifications.js', 'utf8')

type Listener = (event: object) => void
const listeners = new Map<string, Listener>()
const showNotification = vi.fn<(title: string, options: object) => Promise<void>>()
const openWindow = vi.fn<(url: string) => Promise<void>>()
const openApp = {
  focus: vi.fn<() => Promise<void>>(),
  navigate: vi.fn<(url: string) => Promise<void>>(),
}
let windows: object[] = []

beforeEach(() => {
  vi.clearAllMocks()
  windows = []
  new Function('self', source)({
    addEventListener: (name: string, listener: Listener) => listeners.set(name, listener),
    registration: { showNotification },
    clients: { matchAll: async () => windows, openWindow },
  })
})

/** Lance un événement et attend la fin du travail, comme le téléphone. */
async function receive(name: string, event: object) {
  let work: unknown
  listeners.get(name)!({ ...event, waitUntil: (promise: unknown) => (work = promise) })
  await work
}

test('affiche le message reçu', async () => {
  const message = { title: 'Exemple', body: 'Texte', url: '/reglages' }
  await receive('push', { data: { json: () => message } })
  expect(showNotification).toHaveBeenCalledWith(
    'Exemple',
    expect.objectContaining({ body: 'Texte', data: { url: '/reglages' } }),
  )
})

test('un appui ouvre la bonne page, dans l’application déjà ouverte si possible', async () => {
  const notification = { close: vi.fn<() => void>(), data: { url: '/reglages' } }
  await receive('notificationclick', { notification })
  expect(openWindow).toHaveBeenCalledWith('/reglages')
  expect(notification.close).toHaveBeenCalledOnce()

  windows = [openApp]
  await receive('notificationclick', { notification })
  expect(openApp.focus).toHaveBeenCalledOnce()
  expect(openApp.navigate).toHaveBeenCalledWith('/reglages')
  expect(openWindow).toHaveBeenCalledOnce()
})
