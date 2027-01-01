import { expect, test, type Page } from '@playwright/test'
import { answerFunction, fakeServer, signInWithGoogle } from './fakeServer'

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/exemple'

/** Un faux service d'envoi : les tests n'inscrivent jamais un vrai appareil chez Google. */
async function fakePhone(page: Page) {
  await page.context().addInitScript((endpoint) => {
    let isSubscribed = sessionStorage.getItem('exemple') !== null
    const set = (value: boolean) => {
      isSubscribed = value
      if (value) sessionStorage.setItem('exemple', '1')
      else sessionStorage.removeItem('exemple')
    }
    const subscription = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'exemple-p', auth: 'exemple-a' } }),
      unsubscribe: async () => {
        set(false)
        return true
      },
    }
    Object.assign(PushManager.prototype, {
      getSubscription: async () => (isSubscribed ? subscription : null),
      subscribe: async () => {
        set(true)
        return subscription
      },
    })
    let permission = isSubscribed ? 'granted' : 'default'
    Object.defineProperty(Notification, 'permission', { get: () => permission })
    Notification.requestPermission = async () => (permission = 'granted') as NotificationPermission
  }, ENDPOINT)
}

test('activer les notifications, faire un essai, puis les désactiver', async ({ page }) => {
  await fakePhone(page)
  const { rows, writes } = await fakeServer(page)
  rows.profiles = [{ display_name: 'Exemple' }]
  rows.consents = [{ id: 1 }]
  // La fausse base répond aussi à la place de la fonction « notifications ».
  rows.notifications = { publicKey: 'exemple-cle' } as unknown as unknown[]
  const saved = await answerFunction(page, 'save_push_subscription', null)
  await signInWithGoogle(page)

  await page.getByRole('button', { name: 'Activer les notifications' }).click()
  await expect(page.getByText('Cet appareil reçoit les notifications.')).toBeInViewport()
  expect(saved).toEqual([{ endpoint: ENDPOINT, public_key: 'exemple-p', auth_key: 'exemple-a' }])

  rows.push_subscriptions = [{ id: 7, endpoint: ENDPOINT }]
  await page.reload()
  await expect(page.getByText('Cet appareil reçoit les notifications.')).toBeVisible()
  await page.getByRole('button', { name: 'Envoyer un essai' }).click()
  await expect(page.getByText('L’essai est envoyé.')).toBeVisible()

  await page.getByRole('button', { name: 'Désactiver' }).click()
  await expect(page.getByText('Cet appareil ne reçoit plus de notifications.')).toBeInViewport()
  expect(writes).toEqual(['POST notifications', 'DELETE push_subscriptions'])
})
