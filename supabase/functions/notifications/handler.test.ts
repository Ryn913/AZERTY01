// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPushKeys, readPushKeys } from '../_shared/webPush.ts'
import { createHandler } from './handler.ts'

const DATABASE = 'https://base-fictive.invalid'
const TABLE = `${DATABASE}/rest/v1/push_subscriptions`
const MINE = 'https://fcm.googleapis.com/fcm/send/exemple'
const pushKeys = await createPushKeys()

/** Ce que la base, puis le service d'envoi, répondent. */
let rows: () => Response
let pushStatus: number
const requests: { request: string; authorization: string | null }[] = []

beforeEach(async () => {
  // Une vraie clé d'appareil, créée pour ce test.
  const { publicKey } = await readPushKeys(await createPushKeys())
  rows = () => Response.json([{ id: 7, endpoint: MINE, public_key: publicKey, auth_key: 'a'.repeat(22) }])
  pushStatus = 201
  requests.length = 0
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const authorization = new Headers(options.headers).get('Authorization')
    requests.push({ request: `${options.method} ${url}`, authorization })
    if (!url.startsWith(DATABASE)) return new Response(null, { status: pushStatus })
    return options.method === 'GET' ? rows() : new Response(null, { status: 204 })
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function ask(method: string, body?: unknown, keys: string | undefined = pushKeys) {
  const request = new Request(`${DATABASE}/functions/v1/notifications`, {
    method,
    headers: { apikey: 'exemple', Authorization: 'Bearer exemple-acces' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  })
  return createHandler({ pushKeys: keys, databaseUrl: DATABASE })(request)
}
const code = async (response: Response) => ((await response.json()) as { code: string }).code

test('donne seulement la clé publique', async () => {
  const response = await ask('GET')
  expect(await response.json()).toEqual({ publicKey: (await readPushKeys(pushKeys)).publicKey })
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  expect((await ask('OPTIONS')).status).toBe(204)
})

test('envoie un essai à mon appareil, avec mes droits dans la base', async () => {
  const response = await ask('POST', { endpoint: MINE })
  expect(response.status).toBe(200)
  expect(requests.map(({ request }) => request)).toEqual([
    `GET ${TABLE}?select=id,endpoint,public_key,auth_key`,
    `POST ${MINE}`,
  ])
  expect(requests[0]!.authorization).toBe('Bearer exemple-acces')
  // La session de la personne ne part jamais chez Google ou Apple.
  expect(requests[1]!.authorization).toMatch(/^vapid /)
})

test('n’envoie rien à une adresse qui n’est pas à moi', async () => {
  const response = await ask('POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/autre' })
  expect([response.status, await code(response)]).toEqual([404, 'DEVICE_NOT_FOUND'])
  expect(requests).toHaveLength(1)
})

test('oublie un appareil désinscrit', async () => {
  pushStatus = 410
  expect(await code(await ask('POST', { endpoint: MINE }))).toBe('DEVICE_NOT_FOUND')
  expect(requests.at(-1)).toEqual({ request: `DELETE ${TABLE}?id=eq.7`, authorization: 'Bearer exemple-acces' })
})

test('garde l’appareil après une panne du service d’envoi', async () => {
  pushStatus = 500
  const response = await ask('POST', { endpoint: MINE })
  expect([response.status, await code(response)]).toEqual([502, 'PUSH_FAILED'])
  expect(requests).toHaveLength(2)
})

test.each([
  ['sans session', 401, 401, 'NOT_SIGNED_IN'],
  ['base en panne', 500, 502, 'DATABASE_ERROR'],
])('%s', async (_name, databaseStatus, status, expected) => {
  rows = () => new Response(null, { status: databaseStatus })
  const response = await ask('POST', { endpoint: MINE })
  expect([response.status, await code(response)]).toEqual([status, expected])
  expect(requests).toHaveLength(1)
})

test('refuse une demande incomplète, et le dit quand les clés manquent', async () => {
  expect((await ask('POST', { endpoint: 3 })).status).toBe(400)
  expect((await ask('POST')).status).toBe(400)
  expect((await ask('DELETE')).status).toBe(405)
  expect(await code(await ask('GET', undefined, ''))).toBe('NOT_CONFIGURED')
  expect(requests).toEqual([])
})
