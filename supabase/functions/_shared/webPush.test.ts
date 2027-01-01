// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest'
import {
  createPushKeys,
  createSignature,
  encrypt,
  fromBase64Url,
  readPushKeys,
  sendPush,
  toBase64Url,
} from './webPush.ts'

// L'exemple publié dans la norme RFC 8291, partie 5 et annexe A. Il ne protège rien.
const PHONE = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
const PHONE_CODE = 'BTBZMqHH6r4Tts7J_aSIgg'
const SALT = 'DGv6ra1nlYgDCS1FRnbzlw'
const SENDER = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
const SENDER_D = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'
const RESULT =
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
  'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
  'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'

const device = {
  endpoint: 'https://web.push.apple.com/exemple-appareil',
  public_key: PHONE,
  auth_key: PHONE_CODE,
}
const push = vi.fn<typeof fetch>()

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  push.mockReset()
})

test('chiffre comme l’exemple de la norme', async () => {
  const point = fromBase64Url(SENDER)
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' }
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: toBase64Url(point.slice(1, 33)),
    y: toBase64Url(point.slice(33)),
  }
  const sender = {
    publicKey: await crypto.subtle.importKey('raw', point, algorithm, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: SENDER_D }, algorithm, false, ['deriveBits']),
  }
  const text = 'When I grow up, I want to be a watermelon'
  expect(toBase64Url(await encrypt(text, device, fromBase64Url(SALT), sender))).toBe(RESULT)
})

test('deux messages identiques ne se ressemblent pas', async () => {
  const [first, second] = [await encrypt('Exemple', device), await encrypt('Exemple', device)]
  expect(toBase64Url(first)).not.toBe(toBase64Url(second))
})

test('signe pour le bon service, et pour une heure', async () => {
  const keys = await readPushKeys(await createPushKeys())
  const now = Date.parse('2027-02-08T12:00:00Z')
  const header = await createSignature(device.endpoint, keys, 'https://exemple.test', now)

  const [, content, signature, publicKey] = /^vapid t=(.+)\.(.+), k=(.+)$/.exec(header)!
  const [head, claims] = content!
    .split('.')
    .map((part) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as unknown)
  expect(head).toEqual({ typ: 'JWT', alg: 'ES256' })
  expect(claims).toEqual({
    aud: 'https://web.push.apple.com',
    exp: now / 1000 + 3600,
    sub: 'https://exemple.test',
  })
  expect(publicKey).toBe(keys.publicKey)

  const algorithm = { name: 'ECDSA', namedCurve: 'P-256' }
  const verifier = await crypto.subtle.importKey('raw', fromBase64Url(publicKey!), algorithm, false, ['verify'])
  const isValid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    verifier,
    fromBase64Url(signature!),
    new TextEncoder().encode(content),
  )
  expect(isValid).toBe(true)
})

test('refuse des clés incomplètes', async () => {
  await expect(readPushKeys('exemple')).rejects.toThrow('PUSH_KEYS')
})

const send = async () =>
  sendPush({
    device,
    message: { title: 'Exemple', body: 'Exemple', url: '/' },
    keys: await readPushKeys(await createPushKeys()),
    contact: 'https://exemple.test',
    maxDelaySeconds: 300,
  })

test('envoie à l’adresse de l’appareil, sans montrer le message', async () => {
  vi.stubGlobal('fetch', push.mockResolvedValue(new Response(null, { status: 201 })))
  expect(await send()).toBe('sent')
  const [url, options] = push.mock.calls[0]!
  expect(url).toBe(device.endpoint)
  expect(options).toMatchObject({
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Encoding': 'aes128gcm', TTL: '300', Urgency: 'high' },
  })
  expect(new TextDecoder().decode(options!.body as Uint8Array)).not.toContain('Exemple')
})

test.each([
  [404, 'gone'],
  [410, 'gone'],
  [403, 'failed'],
  [302, 'failed'],
  [500, 'failed'],
])('réponse %i du service : %s', async (status, result) => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', push.mockResolvedValue(new Response(null, { status })))
  expect(await send()).toBe(result)
  expect(JSON.stringify(log.mock.calls)).not.toContain('exemple-appareil')
})

test('service injoignable : pas de panne', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', push.mockRejectedValue(new TypeError(`échec vers ${device.endpoint}`)))
  expect(await send()).toBe('failed')
  expect(JSON.stringify(log.mock.calls)).not.toContain('exemple-appareil')
})
