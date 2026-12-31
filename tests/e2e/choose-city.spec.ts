import { expect, test } from '@playwright/test'

test('choisir sa ville, puis voir ses horaires', async ({ page }) => {
  // Une minute d'avance : le temps de choisir la ville avant de figer l'horloge à 17:00.
  await page.clock.install({ time: new Date('2027-02-08T16:59:00+01:00') })
  await page.goto('/')

  const title = page.getByRole('heading', { level: 1 })
  const nav = page.getByRole('navigation', { name: 'Navigation principale' })

  await test.step('sans ville, l’application propose d’en choisir une', async () => {
    await expect(title).toHaveText('Aujourd’hui')
    await page.getByRole('link', { name: 'Choisir ma ville' }).click()
    await expect(title).toHaveText('Réglages')
  })

  await test.step('chercher et choisir Paris', async () => {
    await page.getByRole('searchbox', { name: 'Chercher une ville' }).fill('paris')
    await page.getByRole('button', { name: 'Paris (75), France' }).click()
    await expect(page.getByRole('main').getByRole('status')).toHaveText('Ville enregistrée sur cet appareil.')
  })

  await test.step('voir les horaires du jour et le compte à rebours', async () => {
    await nav.getByRole('link', { name: 'Aujourd’hui' }).click()
    await expect(page.getByText('Paris, lundi 8 février 2027')).toBeVisible()
    await expect(page.getByRole('main').getByRole('listitem')).toHaveText([
      'Fin du suhoor 06:14',
      'Fajr 06:24',
      'Dhuhr 13:05',
      'Asr 15:34',
      'Iftar (Maghrib) 17:59',
      'Isha 19:47',
    ])

    await page.clock.pauseAt(new Date('2027-02-08T17:00:00+01:00'))
    await expect(page.getByRole('timer')).toHaveText('dans 59 min 00 s')
    await page.clock.runFor(1000)
    await expect(page.getByRole('timer')).toHaveText('dans 58 min 59 s')
  })

  await test.step('voir les horaires du mois', async () => {
    await nav.getByRole('link', { name: 'Mois' }).click()
    await expect(page.locator('tr[aria-current="date"] > *')).toHaveText([
      'lun. 8',
      '06:14',
      '06:24',
      '13:05',
      '15:34',
      '17:59',
      '19:47',
    ])
  })

  await test.step('la ville reste choisie après un rechargement', async () => {
    await page.reload()
    await expect(page.getByText('Paris, du lundi 8 février au mardi 9 mars 2027')).toBeVisible()
  })
})
