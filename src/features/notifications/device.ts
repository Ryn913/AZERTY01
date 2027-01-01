// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { z } from 'zod'
import { readSubscription, unsubscribe } from '../../lib/pushSubscription'
import { withMaxWait } from '../../lib/queryClient'
import { getSupabase } from '../../lib/supabase'

/** « blocked » : l'autorisation est refusée. Seuls les réglages du téléphone peuvent la redonner. */
export type DeviceState = 'active' | 'inactive' | 'blocked'

const keySchema = z.object({ publicKey: z.string() })
const subscriptionSchema = z.object({
  endpoint: z.string(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
})
const rowsSchema = z.array(z.object({ id: z.number(), endpoint: z.string() }))

/** Parle à la fonction `notifications` du serveur : supabase/functions/notifications. */
async function callFunction(options: { method: 'GET' | 'POST'; body?: { endpoint: string } }) {
  const { data, error } = await withMaxWait((signal) =>
    getSupabase().functions.invoke<unknown>('notifications', { ...options, signal }),
  )
  if (error) throw error
  return data
}

/** La ligne de cet appareil dans la base. La base donne seulement les appareils de la personne. */
async function findRow(endpoint: string) {
  const { data } = await withMaxWait((signal) =>
    getSupabase().from('push_subscriptions').select('id, endpoint').abortSignal(signal).throwOnError(),
  )
  return rowsSchema.parse(data).find((row) => row.endpoint === endpoint)
}

export async function readDevice(): Promise<DeviceState> {
  if (Notification.permission === 'denied') return 'blocked'
  const subscription = await readSubscription()
  return subscription && (await findRow(subscription.endpoint)) ? 'active' : 'inactive'
}

/** Inscrit cet appareil. L'autorisation doit déjà être donnée. */
export async function registerDevice() {
  const { pushManager } = await withMaxWait(() => navigator.serviceWorker.ready)
  const { publicKey } = keySchema.parse(await callFunction({ method: 'GET' }))
  // Une ancienne inscription peut dater d'autres clés : le navigateur refuserait la nouvelle.
  await unsubscribe()
  const subscription = await withMaxWait(() =>
    pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }),
  )
  const { endpoint, keys } = subscriptionSchema.parse(subscription.toJSON())
  await withMaxWait((signal) =>
    getSupabase()
      .rpc('save_push_subscription', { endpoint, public_key: keys.p256dh, auth_key: keys.auth })
      .abortSignal(signal)
      .throwOnError(),
  )
}

export async function removeDevice() {
  const subscription = await readSubscription()
  if (!subscription) return
  await subscription.unsubscribe()
  try {
    const row = await findRow(subscription.endpoint)
    if (!row) return
    await withMaxWait((signal) =>
      getSupabase().from('push_subscriptions').delete().eq('id', row.id).abortSignal(signal).throwOnError(),
    )
  } catch {
    // Sans Internet : l'appareil ne reçoit déjà plus rien. Le serveur l'oubliera à son prochain envoi.
  }
}

export async function sendTest() {
  const subscription = await readSubscription()
  if (!subscription) throw new Error('Cet appareil n’est plus inscrit')
  await callFunction({ method: 'POST', body: { endpoint: subscription.endpoint } })
}
