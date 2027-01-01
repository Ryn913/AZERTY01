/** Sur iPhone, vrai seulement quand l'application est ouverte depuis l'écran d'accueil. */
export const canReceiveNotifications = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** L'inscription de cet appareil chez Google, Apple, Mozilla ou Microsoft, ou `null`. */
export async function readSubscription() {
  if (!canReceiveNotifications()) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

/** Après cela, cet appareil ne reçoit plus rien, même si notre serveur essaie encore. */
export async function unsubscribe() {
  await (await readSubscription())?.unsubscribe()
}
