// Affiche les notifications, même quand l'application est fermée. Ajouté au service worker par vite.config.ts.
// Ce fichier ne passe pas par Vite. Le message est écrit par supabase/functions/_shared/webPush.ts.
/* global self */

self.addEventListener('push', (event) => {
  const { title, body, url } = event.data.json()
  // Un iPhone retire l'autorisation si un message reçu n'affiche rien.
  event.waitUntil(
    self.registration.showNotification(title, { body, lang: 'fr', icon: '/icon-192.png', data: { url } }),
  )
})

async function openPage(url) {
  const [openApp] = await self.clients.matchAll({ type: 'window' })
  if (!openApp) return self.clients.openWindow(url)
  await openApp.focus()
  return openApp.navigate(url)
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openPage(event.notification.data.url))
})
