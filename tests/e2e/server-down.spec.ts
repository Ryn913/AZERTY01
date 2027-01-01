import { expect, test } from '@playwright/test'

// Sans cela, le navigateur peut cacher au test les demandes envoyées à la base.
test.use({ serviceWorkers: 'block' })

test('base coupée : un message clair, des horaires visibles, puis retour à la normale', async ({
  page,
}) => {
  // Pendant le Ramadan, c'est la fiche du jour qui prévient : voir daily-content.spec.ts.
  await page.clock.setFixedTime('2027-01-15T12:00:00Z')
  let isDown = true
  await page.route('https://base-fictive.invalid/**', (route) =>
    isDown
      ? route.abort('connectionrefused')
      : route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }),
  )
  await page.addInitScript(() =>
    localStorage.setItem(
      'ramadan:city',
      JSON.stringify({
        name: 'Paris',
        region: '75',
        country: 'FR',
        latitude: 48.85,
        longitude: 2.35,
        timeZone: 'Europe/Paris',
      }),
    ),
  )

  await page.goto('/')
  // Les horaires n'attendent pas la base.
  await expect(page.getByRole('timer')).toBeVisible()

  const message = page.getByText('Notre serveur ne répond pas pour le moment.')
  await expect(message).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('timer')).toBeVisible()

  isDown = false
  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(message).toBeHidden()

  // La base répond dès l'ouverture : aucun message.
  const answer = page.waitForResponse('https://base-fictive.invalid/**')
  await page.reload()
  expect((await answer).ok()).toBe(true)
  await expect(page.getByRole('timer')).toBeVisible()
  await expect(message).toBeHidden()
})

test('base muette et accès à renouveler : une personne connectée est prévenue aussi', async ({
  context,
}) => {
  await context.route('https://base-fictive.invalid/**', () => {}) // jamais de réponse
  await context.addInitScript(() =>
    localStorage.setItem(
      'sb-base-fictive-auth-token',
      JSON.stringify({
        access_token: 'exemple-acces',
        refresh_token: 'exemple-suite',
        token_type: 'bearer',
        expires_at: 1,
        user: { id: 'exemple', email: 'exemple@exemple.test' },
      }),
    ),
  )

  // L'horloge est commune aux deux pages : la régler dans chacune en même temps fait échouer le test.
  await context.clock.setFixedTime('2027-01-15T12:00:00Z')
  await Promise.all(
    [
      { path: '/', message: 'Notre serveur ne répond pas pour le moment.' },
      { path: '/reglages', message: 'Impossible de vérifier le compte pour le moment.' },
    ].map(async ({ path, message }) => {
      const page = await context.newPage()
      await page.goto(path)
      await expect(page.getByText(message)).toBeVisible({ timeout: 15_000 })
    }),
  )
})
