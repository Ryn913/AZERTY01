// Envoie une notification chiffrée à un appareil. Suit les normes RFC 8291 (chiffrement) et RFC 8292
// (signature), avec la cryptographie du navigateur : le même code tourne sur le serveur et dans les tests.

export type Device = { endpoint: string; public_key: string; auth_key: string }

/** `url` : la page à ouvrir quand on appuie sur la notification. */
export type Message = { title: string; body: string; url: string }

type Bytes = Uint8Array<ArrayBuffer>

const utf8 = (text: string): Bytes => new TextEncoder().encode(text)
const join = (...parts: Bytes[]): Bytes => new Uint8Array(parts.flatMap((part) => [...part]))

export const toBase64Url = (bytes: Bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

export const fromBase64Url = (text: string): Bytes =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))

export type PushKeys = { publicKey: string; signingKey: CryptoKey }

/** Lit `PUSH_KEYS` : 64 octets publics, puis 32 octets secrets. */
export async function readPushKeys(text: string): Promise<PushKeys> {
  const bytes = fromBase64Url(text.trim())
  if (bytes.length !== 96) throw new Error('PUSH_KEYS : longueur inattendue')
  const [x, y, d] = [0, 32, 64].map((start) => toBase64Url(bytes.slice(start, start + 32)))
  return {
    publicKey: toBase64Url(join(new Uint8Array([4]), bytes.slice(0, 64))),
    signingKey: await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x, y, d },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign'],
    ),
  }
}

/** Crée de nouvelles clés, dans la forme lue par `readPushKeys`. */
export async function createPushKeys() {
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])
  const { x, y, d } = await crypto.subtle.exportKey('jwk', privateKey)
  return toBase64Url(join(...[x, y, d].map((part) => fromBase64Url(part ?? ''))))
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' }

async function derive(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  )
  return new Uint8Array(bits)
}

/** Seul l'appareil peut lire le résultat : ni Google, ni Apple. */
export async function encrypt(
  text: string,
  device: Pick<Device, 'public_key' | 'auth_key'>,
  // Nouveaux à chaque message. Donnés seulement par les tests, pour comparer avec l'exemple de la norme.
  salt: Bytes = crypto.getRandomValues(new Uint8Array(16)),
  sender?: CryptoKeyPair,
): Promise<Bytes> {
  const { publicKey, privateKey } = sender ?? (await crypto.subtle.generateKey(ECDH, true, ['deriveBits']))
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))
  const devicePublic = fromBase64Url(device.public_key)
  const deviceKey = await crypto.subtle.importKey('raw', devicePublic, ECDH, false, [])
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: deviceKey }, privateKey, 256)

  const secret = await derive(
    new Uint8Array(shared),
    fromBase64Url(device.auth_key),
    join(utf8('WebPush: info\0'), devicePublic, senderPublic),
    32,
  )
  const contentKey = await crypto.subtle.importKey(
    'raw',
    await derive(secret, salt, utf8('Content-Encoding: aes128gcm\0'), 16),
    'AES-GCM',
    false,
    ['encrypt'],
  )
  const iv = await derive(secret, salt, utf8('Content-Encoding: nonce\0'), 12)
  // 2 : fin du message.
  const clear = join(utf8(text), new Uint8Array([2]))
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, contentKey, clear))

  // En-tête : sel, taille maximale (4096), longueur de la clé (65), clé.
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), senderPublic, encrypted)
}

/** Prouve à Google ou à Apple que le message vient de notre serveur. Valable une heure. */
export async function createSignature(endpoint: string, keys: PushKeys, contact: string, now = Date.now()) {
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 3600,
    sub: contact,
  }
  const content = [{ typ: 'JWT', alg: 'ES256' }, claims]
    .map((part) => toBase64Url(utf8(JSON.stringify(part))))
    .join('.')
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keys.signingKey,
    utf8(content),
  )
  return `vapid t=${content}.${toBase64Url(new Uint8Array(signature))}, k=${keys.publicKey}`
}

type SendOptions = {
  device: Device
  message: Message
  keys: PushKeys
  /** Adresse https de notre serveur, demandée par la norme. */
  contact: string
  /** Au-delà, un appareil éteint ne reçoit plus le message. */
  maxDelaySeconds: number
}

/** « gone » : l'appareil s'est désinscrit, il faut l'oublier. */
export async function sendPush(options: SendOptions): Promise<'sent' | 'gone' | 'failed'> {
  const { device, message, keys, contact, maxDelaySeconds } = options
  try {
    const response = await fetch(device.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await createSignature(device.endpoint, keys, contact),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(maxDelaySeconds),
        Urgency: 'high',
      },
      body: await encrypt(JSON.stringify(message), device),
      redirect: 'manual', // ne jamais suivre vers un autre site
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return 'sent'
    if (response.status === 404 || response.status === 410) return 'gone'
    // Sans l'adresse de l'appareil : elle ne doit pas être dans les journaux.
    console.error(`Notification refusée : ${response.status} par ${new URL(device.endpoint).host}`)
  } catch (error) {
    console.error('Notification non envoyée :', error instanceof Error ? error.name : 'erreur')
  }
  return 'failed'
}
