import { readFile, writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const paris = {
  name: 'Paris',
  region: '75',
  country: 'FR',
  latitude: 48.85,
  longitude: 2.35,
  timeZone: 'Europe/Paris',
}

/** Ouvre l'application avec Paris déjà choisie, et attend qu'elle soit gardée sur l'appareil. */
async function openInstalledApp(page: Page) {
  await page.goto('/')
  await page.evaluate((city) => localStorage.setItem('ramadan:city', JSON.stringify(city)), paris)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(page.getByRole('timer')).toBeVisible()
}

test('l’application a un nom et des icônes pour l’écran d’accueil', async ({ page }) => {
  await page.goto('/')
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await page.request.get(manifestUrl ?? '')).json()
  expect(manifest).toMatchObject({ name: 'Ramadan en famille', display: 'standalone' })

  // L'iPhone lit sa propre icône, pas celles du manifeste.
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  const icons = manifest.icons.map((icon: { src: string }) => `/${icon.src}`)
  for (const url of [appleIcon ?? '', ...icons]) {
    const response = await page.request.get(url)
    expect(response.headers()['content-type'], url).toBe('image/png')
  }
})

test('sans Internet, les horaires et la liste des villes restent disponibles', async ({
  page,
  context,
}) => {
  await openInstalledApp(page)
  await context.setOffline(true)

  await page.reload()
  await expect(page.getByRole('timer')).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(6)

  await page.goto('/mois')
  await expect(page.getByRole('table')).toBeVisible()

  await page.goto('/reglages')
  await page.getByRole('searchbox', { name: 'Changer de ville' }).fill('marseille')
  await expect(page.getByRole('button', { name: 'Marseille (13), France' })).toBeVisible()
})

test('une nouvelle version attend l’accord avant de remplacer l’ancienne', async ({ page }) => {
  const newVersion = page.locator('meta[name="test-version"]')
  const message = page.getByText('Nouvelle version disponible')
  const html = await readFile('dist/index.html', 'utf8')
  const worker = await readFile('dist/sw.js', 'utf8')
  await openInstalledApp(page)
  await expect(message).toBeHidden()

  try {
    // Met en ligne une fausse nouvelle version, avec une page d'accueil différente.
    await writeFile(
      'dist/index.html',
      html.replace('</head>', '<meta name="test-version" /></head>'),
    )
    await writeFile(
      'dist/sw.js',
      worker.replace(/(url:"index\.html",revision:")\w+/, '$1nouvelle'),
    )

    // Le navigateur attend quelques secondes avant de chercher une nouvelle version.
    await page.reload()
    await expect(message).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('timer')).toBeVisible()
    await expect(newVersion).toHaveCount(0)

    await page.getByRole('button', { name: 'Mettre à jour' }).click()
    await expect(newVersion).toHaveCount(1)
    await expect(page.getByRole('timer')).toBeVisible()
    await expect(message).toBeHidden()
  } finally {
    await writeFile('dist/index.html', html)
    await writeFile('dist/sw.js', worker)
  }
})
