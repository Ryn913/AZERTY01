import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('ajouter les horaires du mois au calendrier, même sans Internet', async ({ page, context }) => {
  await page.goto('/reglages')
  await page.getByRole('searchbox', { name: 'Chercher une ville' }).fill('paris')
  await page.getByRole('button', { name: 'Paris (75), France' }).click()
  await page.getByRole('link', { name: 'Mois' }).click()
  await context.setOffline(true)

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Ajouter au calendrier' }).click()
  const download = await downloading
  await expect(page.getByText('Fichier créé.')).toBeVisible()

  expect(download.suggestedFilename()).toBe('ramadan.ics')
  const file = await readFile(await download.path(), 'utf8')
  expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(60)
  // La page affiche 06:14 et 17:59 à Paris, soit une heure de moins en temps universel.
  expect(file).toContain('DTSTART:20270208T051400Z')
  expect(file).toContain('DTSTART:20270208T165900Z')
})
