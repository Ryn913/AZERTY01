import { readFile } from 'node:fs/promises'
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

test('signaler une erreur sans compte, avec un refus puis un envoi réussi', async ({ page }) => {
  await openAt(page, '2027-02-10T12:00:00Z')
  const sent: unknown[] = []
  await page.context().route('**/rest/v1/rpc/report_content', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({
      ...(sent.length === 1
        ? { status: 400, json: { code: 'TOO_MANY_REPORTS', message: 'EXEMPLE' } }
        : { status: 204 }),
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    })
  })

  await page.getByText('Signaler une erreur').click()
  await page.getByLabel('Quelle est l’erreur ?').fill('EXEMPLE faute')
  await page.getByRole('button', { name: 'Envoyer' }).click()
  await expect(page.getByText('Trop de signalements envoyés.')).toBeVisible()

  await page.getByRole('button', { name: 'Envoyer' }).click()
  await expect(page.getByText('Merci, le signalement est envoyé.')).toBeVisible()
  expect(sent).toEqual(Array(2).fill({ day_number: 3, message: 'EXEMPLE faute' }))
})

test('créer une image à partager dans les deux formats, même sans Internet', async ({
  page,
  context,
}) => {
  // Un appareil sans menu de partage : l'image se télécharge.
  await page.addInitScript(() => Object.assign(navigator, { canShare: undefined }))
  await openAt(page, '2027-02-10T12:00:00Z')
  await expect(page.getByText('EXEMPLE du jour 3')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()

  const size = (name: string) =>
    page
      .getByRole('img', { name })
      .evaluate(async (image: HTMLImageElement) => {
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      })
  await page.getByText('Créer une image à partager').click()
  expect(await size('Image à partager : Verset')).toEqual([1080, 1920])
  // La police arabe est bien là : l'image ne dépend pas de celles du téléphone.
  expect(
    await page.evaluate(() =>
      [...document.fonts].some((font) => font.status === 'loaded' && font.unicodeRange.includes('U+606')),
    ),
  ).toBe(true)

  await page.getByLabel('Carré').check()
  await page.getByLabel('Hadith').check()
  expect(await size('Image à partager : Hadith')).toEqual([1080, 1080])

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Télécharger l’image' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('ramadan-hadith.png')
  const file = await readFile(await download.path())
  expect(file.subarray(1, 4).toString()).toBe('PNG')
  await expect(page.getByText('Image téléchargée.')).toBeVisible()
})

test('partager l’image avec un prénom : le menu du téléphone reçoit l’image à jour', async ({ page }) => {
  // Faux menu de partage : note ce que l'application lui donne, et si l'appui compte encore.
  await page.addInitScript(() => {
    const shared: object[] = []
    Object.assign(window, { shared })
    Object.assign(navigator, {
      canShare: () => true,
      share: async ({ files, ...others }: { files: File[] }) => {
        const isAllowed = navigator.userActivation.isActive
        const sizes = files.map(({ name, size }) => [name, size > 10_000])
        shared.push({ isAllowed, sizes, others })
      },
    })
  })
  await openAt(page, '2027-02-10T12:00:00Z')
  await page.getByText('Créer une image à partager').click()
  const image = page.getByRole('img', { name: 'Image à partager : Verset' })
  const before = await image.getAttribute('src')

  await page.getByLabel('Prénom (facultatif)').fill('Exemple')
  await page.getByRole('button', { name: 'Partager l’image' }).click()
  expect(await image.getAttribute('src')).not.toBe(before)
  expect(await page.evaluate(() => (window as unknown as { shared: object[] }).shared)).toEqual([
    { isAllowed: true, sizes: [['ramadan-verset.png', true]], others: {} },
  ])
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
