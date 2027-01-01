import { z } from 'zod'
import { readPushKeys, sendPush } from '../_shared/webPush.ts'

const CORS = {
  // Aucun cookie : sans la session de la personne, un autre site ne peut rien demander.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })
const refuse = (status: number, code: string, message: string) => reply({ code, message }, status)

const requestSchema = z.object({ endpoint: z.string() })
const devicesSchema = z.array(
  z.object({ id: z.number(), endpoint: z.string(), public_key: z.string(), auth_key: z.string() }),
)

const TEST_MESSAGE = {
  title: 'Essai réussi',
  body: 'Cet appareil reçoit bien les notifications.',
  url: '/reglages',
}

type Settings = { pushKeys: string | undefined; databaseUrl: string }

/**
 * GET : la clé publique, demandée par le navigateur pour s'inscrire.
 * POST : envoie une notification d'essai à un appareil de la personne connectée.
 */
export const createHandler = ({ pushKeys, databaseUrl }: Settings) =>
  async function handle(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    if (!pushKeys) return refuse(503, 'NOT_CONFIGURED', 'Les clés d’envoi manquent.')
    const keys = await readPushKeys(pushKeys)
    if (request.method === 'GET') return reply({ publicKey: keys.publicKey })
    if (request.method !== 'POST') return refuse(405, 'BAD_REQUEST', 'Demande inconnue.')

    const body = requestSchema.safeParse(await request.json().catch(() => null))
    if (!body.success) return refuse(400, 'BAD_REQUEST', 'L’appareil manque.')

    // Lit la base avec les droits de la personne : elle ne voit que ses propres appareils.
    const askDatabase = (method: string, query: string) =>
      fetch(`${databaseUrl}/rest/v1/push_subscriptions?${query}`, {
        method,
        headers: {
          apikey: request.headers.get('apikey') ?? '',
          Authorization: request.headers.get('Authorization') ?? '',
        },
        signal: AbortSignal.timeout(10_000),
      })

    const rows = await askDatabase('GET', 'select=id,endpoint,public_key,auth_key')
    if (rows.status === 401 || rows.status === 403) return refuse(401, 'NOT_SIGNED_IN', 'Il faut se connecter.')
    if (!rows.ok) return refuse(502, 'DATABASE_ERROR', 'La base ne répond pas.')
    const device = devicesSchema.parse(await rows.json()).find((row) => row.endpoint === body.data.endpoint)
    if (!device) return refuse(404, 'DEVICE_NOT_FOUND', 'Cet appareil n’est pas inscrit.')

    const result = await sendPush({
      device,
      message: TEST_MESSAGE,
      keys,
      contact: databaseUrl,
      maxDelaySeconds: 300,
    })
    if (result === 'sent') return reply({ sent: true })
    if (result === 'failed') return refuse(502, 'PUSH_FAILED', 'La notification n’est pas partie.')
    await askDatabase('DELETE', `id=eq.${device.id}`)
    return refuse(404, 'DEVICE_NOT_FOUND', 'Cet appareil n’est plus inscrit.')
  }
