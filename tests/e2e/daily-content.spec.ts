import { expect, test, type Page } from '@playwright/test'

// Textes fictifs : aucun vrai verset ni hadith dans le dépôt public.
const example = {
  verse_ref: 'EXEMPLE référence',
  verse_text: 'هذا نص تجريبي', // « ceci est un texte d'essai »
  verse_translation: 'EXEMPLE traduction',
  hadith_text: 'EXEMPLE hadith',
  hadith_source: 'EXEMPLE source',
  hadith_grade: 'EXEMPLE degré',
  explanation: 'EXEMPLE explication',
  action: 'EXEMPLE action',
}

/** Fausse base : une fiche par jour, sauf le jour 5. */
async function openAt(page: Page, time: string) {
  await page.clock.setFixedTime(time)
  await page.context().route('https://base-fictive.invalid/**', (route) => {
    const day = new URL(route.request().url()).searchParams.get('day_number')?.replace('eq.', '')
    return route.fulfill({
      json: day && day !== '5' ? [{ ...example, explanation: `EXEMPLE du jour ${day}` }] : [],
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    })
  })
  await page.goto('/')
}

test('la fiche suit la date et le premier jour choisi, même sans ville', async ({ page }) => {
  await openAt(page, '2027-02-10T12:00:00Z')
  await expect(page.getByText('EXEMPLE du jour 3')).toBeVisible()
  await expect(page.getByText('Source : EXEMPLE source')).toBeVisible()
  await expect(page.getByText('Degré : EXEMPLE degré')).toBeVisible()
  await expect(page.getByText(example.verse_text)).toHaveCSS('direction', 'rtl')

  await page.getByRole('link', { name: 'Réglages' }).click()
  await page.getByLabel('Premier jour du Ramadan').selectOption('-1')
  await page.getByRole('link', { name: 'Aujourd’hui' }).click()
  await expect(page.getByText('EXEMPLE du jour 4')).toBeVisible()
})

test('avant le Ramadan, après, et sans fiche : un message clair', async ({ page }) => {
  await openAt(page, '2027-01-15T12:00:00Z')
  await expect(page.getByText('Chaque jour à partir du lundi 8 février')).toBeVisible()

  await page.clock.setFixedTime('2027-03-10T12:00:00Z')
  await page.reload()
  await expect(page.getByText('Les fiches de ce Ramadan sont terminées.')).toBeVisible()

  await page.clock.setFixedTime('2027-02-12T12:00:00Z')
  await page.reload()
  await expect(page.getByText('La fiche de ce jour n’est pas disponible')).toBeVisible()
})

test('application rouverte sans Internet : la fiche déjà lue reste, les autres attendent', async ({
  page,
  context,
}) => {
  await openAt(page, '2027-02-10T12:00:00Z')
  await expect(page.getByText('EXEMPLE du jour 3')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)

  await page.reload()
  await expect(page.getByText('EXEMPLE du jour 3')).toBeVisible()

  await page.clock.setFixedTime('2027-02-11T12:00:00Z')
  await page.reload()
  await expect(page.getByText('Pas de connexion Internet.')).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('EXEMPLE du jour 4')).toBeVisible()
})
