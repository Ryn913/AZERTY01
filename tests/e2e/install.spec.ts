import { expect, test } from '@playwright/test'

const iphone = (version: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1`

test.describe('sur iPhone', () => {
  test.use({ userAgent: iphone('18_7') })

  test('de l’écran du jour au guide, puis au calendrier, même sans Internet', async ({ page, context }) => {
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await context.setOffline(true)

    await page.getByRole('link', { name: 'Installer l’application' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Installer l’application' })).toBeFocused()
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(4)
    // Le vrai dessin de l'icône, celui qui apparaîtra sur l'écran d'accueil.
    const icon = page.locator('img[src="/icon-192.png"]').last()
    await icon.scrollIntoViewIfNeeded()
    expect(await icon.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(192)

    await page.getByRole('link', { name: 'Ajouter les horaires au calendrier' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Mois' })).toBeVisible()
  })
})

test.describe('sur un iPhone trop ancien pour les rappels', () => {
  test.use({ userAgent: iphone('16_3') })

  test('le guide le dit clairement', async ({ page }) => {
    await page.goto('/installer')
    await expect(page.getByRole('heading', { name: 'Cet iPhone est trop ancien pour les rappels' })).toBeVisible()
    await expect(page.getByText('Il a iOS 16.3.')).toBeVisible()
  })
})

test('téléphone trop ancien pour ouvrir l’application : un message à la place d’une page vide', async ({
  page,
}) => {
  await page.addInitScript(() => Reflect.deleteProperty(Array.prototype, 'at'))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Ce téléphone est trop ancien pour l’application.')
})
