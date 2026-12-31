import { expect, test } from '@playwright/test'

// Comme pendant une mise en ligne : la page demande un fichier d'une autre version.
const SCRIPT = '**/assets/index-*.js'
const missing = { status: 404, body: 'Fichier introuvable' }

test('un fichier absent un instant : l’application se recharge toute seule', async ({ page }) => {
  await page.route(SCRIPT, (route) => route.fulfill(missing), { times: 1 })
  await page.goto('/mois')
  await expect(page.getByRole('alert')).toContainText('Mise à jour en cours')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('alert')).toBeHidden()
})

test('un fichier toujours absent : un message clair, sans rechargement en boucle', async ({ page }) => {
  let requests = 0
  await page.route(SCRIPT, (route) => {
    requests += 1
    return route.fulfill(missing)
  })
  await page.goto('/')
  const reload = page.getByRole('button', { name: 'Recharger la page' })
  await expect(reload).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('L’application n’a pas pu s’ouvrir.')
  await page.waitForTimeout(3500)
  expect(requests).toBe(2)

  await page.unroute(SCRIPT)
  await reload.click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
