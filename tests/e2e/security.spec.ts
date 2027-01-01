import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type Page } from '@playwright/test'

const violations = (page: Page) =>
  page.evaluate(() => (window as unknown as { violations: string[] }).violations)

test.beforeEach(async ({ page }) => {
  // Note tout ce que le navigateur bloque, même quand l'application ne le montre pas.
  await page.addInitScript(() => {
    const violations: string[] = []
    Object.assign(window, { violations })
    document.addEventListener('securitypolicyviolation', (event) =>
      violations.push(`${event.effectiveDirective} ${event.blockedURI}`),
    )
  })
})

test('les protections ne bloquent rien d’utile sur les écrans', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    // Une base injoignable a son propre test : ici, on cherche les erreurs de nos fichiers.
    const isServerDown =
      message.text().startsWith('Failed to load resource') &&
      !message.location().url.startsWith(String(baseURL))
    if (message.type() === 'error' && !isServerDown) errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/reglages')
  await page.getByRole('searchbox', { name: 'Chercher une ville' }).fill('paris')
  await page.getByRole('button', { name: 'Paris (75), France' }).click()
  await page.getByRole('combobox', { name: 'Méthode de calcul' }).selectOption({ index: 1 })
  await page.evaluate(() => navigator.serviceWorker.ready)
  expect(await violations(page)).toEqual([])

  for (const path of ['/', '/mois', '/objectifs', '/reglages', '/installer', '/page-inconnue']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await violations(page), path).toEqual([])
  }
  expect(errors).toEqual([])
})

test('un script inconnu ne s’exécute pas', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const external = document.createElement('script')
    external.src = 'https://script-inconnu.invalid/voleur.js'
    const inline = document.createElement('script')
    inline.textContent = 'window.isHacked = true'
    document.body.append(external, inline)
  })

  await expect
    .poll(async () => (await violations(page)).sort())
    .toEqual(['script-src-elem https://script-inconnu.invalid/voleur.js', 'script-src-elem inline'])
  expect(await page.evaluate(() => 'isHacked' in window)).toBe(false)
})

test('un autre site ne peut pas afficher l’application chez lui', async ({ page, baseURL }) => {
  // Un vrai serveur : Chrome bloque une page simulée pour une autre raison, même sans nos protections.
  const otherSite = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html')
    response.end(`<h1>Autre site</h1><iframe src="${baseURL}/"></iframe>`)
  }).listen(0, '127.0.0.1')
  await once(otherSite, 'listening')

  try {
    const refusal = page.waitForEvent('console', (message) =>
      message.text().includes("frame-ancestors 'none'"),
    )
    await page.goto(`http://127.0.0.1:${(otherSite.address() as AddressInfo).port}`)
    await refusal
    await expect(page.getByRole('heading', { name: 'Autre site' })).toBeVisible()
    await expect(page.frameLocator('iframe').getByText('Ramadan en famille')).toHaveCount(0)
  } finally {
    otherSite.close()
  }
})
