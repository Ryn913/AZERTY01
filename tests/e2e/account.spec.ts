import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { answerFunction, fakeServer, SESSION_KEY, signIn, signInWithGoogle } from './fakeServer'

const account = (page: Page) => page.getByText('Connecté avec exemple@exemple.test.')

test('se connecter, rester connecté, puis se déconnecter', async ({ page, context }) => {
  const { calls } = await fakeServer(page)
  await signInWithGoogle(page)

  await expect(account(page)).toBeInViewport()
  await expect(page).toHaveURL('/reglages')
  expect(calls).toEqual([
    {
      path: '/auth/v1/token?grant_type=pkce',
      body: { auth_code: 'exemple-code', code_verifier: expect.stringMatching(/.{43,}/) as unknown },
    },
  ])

  // Application fermée puis rouverte, même sans Internet.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.close()
  const reopened = await context.newPage()
  await context.setOffline(true)
  await reopened.goto('/reglages')
  await expect(account(reopened)).toBeVisible()

  await reopened.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(reopened.getByText('Cet appareil est déconnecté.')).toBeVisible()
  await signIn(reopened).click()
  await expect(reopened.getByText('La connexion n’a pas pu commencer.')).toBeVisible()

  await context.setOffline(false)
  await reopened.reload()
  await expect(signIn(reopened)).toBeVisible()
  expect(await reopened.evaluate((key) => localStorage.getItem(key), SESSION_KEY)).toBeNull()
})

test('première connexion : donner son accord, le garder, puis le retirer', async ({ page }) => {
  const { writes } = await fakeServer(page)
  await signInWithGoogle(page)
  const accept = page.getByRole('button', { name: 'Accepter et continuer' })
  await page.getByLabel('Prénom').fill('Exemple')
  await accept.click()
  await page.getByLabel('J’ai au moins 15 ans.').check()
  await accept.click()
  expect(writes).toEqual([])
  await page.getByLabel('J’accepte que ces informations').check()
  await accept.click()

  await expect(page.getByText('C’est enregistré.')).toBeInViewport()
  expect(writes).toEqual(['POST consents', 'POST profiles'])
  await page.reload()
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await expect(accept).toBeHidden()

  await page.getByText('Retirer l’accord').first().click()
  await page.getByRole('button', { name: 'Retirer l’accord' }).click()
  await expect(page.getByText('L’accord est retiré.')).toBeInViewport()
  expect(writes.slice(2)).toEqual(['PATCH consents'])
  await page.reload()
  await expect(accept).toBeVisible()
  await expect(page.getByLabel('J’accepte que ces informations')).not.toBeChecked()
})

test('télécharger ses données, avec un accord puis après son retrait', async ({ page }) => {
  const { rows } = await fakeServer(page)
  rows.profiles = [{ display_name: 'Exemple' }]
  rows.consents = [{ id: 1 }]
  const data = { prénom: 'Exemple', 'repas à préparer': [] }
  await answerFunction(page, 'export_my_data', data)
  await signInWithGoogle(page)

  const download = async () => {
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Télécharger mes données' }).click()
    const file = await downloading
    expect(file.suggestedFilename()).toBe('mes-donnees-ramadan-en-famille.txt')
    return JSON.parse((await readFile(await file.path(), 'utf8')).replace('\uFEFF', '')) as unknown
  }
  expect(await download()).toEqual(data)
  await expect(page.getByText('Le fichier est téléchargé.')).toBeInViewport()

  await page.getByText('Retirer l’accord').first().click()
  await page.getByRole('button', { name: 'Retirer l’accord' }).click()
  await expect(page.getByText('L’accord est retiré.')).toBeInViewport()
  expect(await download()).toEqual(data)
})

test('supprimer son compte : confirmer, puis ne plus être connecté', async ({ page }) => {
  const { rows, writes } = await fakeServer(page)
  rows.profiles = [{ display_name: 'Exemple' }]
  rows.consents = [{ id: 1 }]
  await signInWithGoogle(page)
  const confirm = page.getByRole('button', { name: 'Supprimer définitivement' })
  await expect(account(page)).toBeVisible()
  await expect(confirm).toBeHidden()

  await page.getByText('Supprimer mon compte').click()
  await confirm.dblclick()
  await expect(page.getByText('Le compte est effacé.', { exact: true })).toBeInViewport()
  expect(writes).toEqual(['POST delete_my_account'])
  await page.reload()
  await expect(signIn(page)).toBeVisible()
  await expect(account(page)).toBeHidden()
})

test('première connexion : refuser n’enregistre rien et efface le compte', async ({ page }) => {
  const { writes } = await fakeServer(page)
  await signInWithGoogle(page)
  await page.getByLabel('Prénom').fill('Exemple')
  await page.getByRole('button', { name: 'Refuser et effacer le compte' }).click()

  // Texte exact : « En cas de refus, le compte est effacé. » est déjà affiché avant.
  await expect(page.getByText('Le compte est effacé.', { exact: true })).toBeInViewport()
  expect(writes).toEqual(['POST cancel_sign_up'])
  await page.reload()
  await expect(signIn(page)).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY)).toBeNull()
})

test('refuser chez Google : un message clair, une seule fois', async ({ page }) => {
  await fakeServer(page)
  await page.goto('/reglages')
  await signIn(page).click()
  await page.getByRole('link', { name: 'Refuser' }).click()

  const message = page.getByText('La connexion avec Google n’a pas abouti.')
  await expect(message).toBeInViewport()
  await expect(page).toHaveURL('/reglages')
  await page.reload()
  await expect(signIn(page)).toBeVisible()
  await expect(message).toBeHidden()
})

test.describe('dans Instagram', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 385.0.0.0',
    permissions: ['clipboard-read', 'clipboard-write'],
  })

  test('propose d’ouvrir Safari ou Chrome, avec le lien à copier', async ({ page, baseURL }) => {
    await fakeServer(page)
    await page.goto('/reglages')
    await expect(page.getByText('ouvrir cette page dans Safari ou Chrome')).toBeVisible()
    await expect(signIn(page)).toBeHidden()

    await page.getByRole('button', { name: 'Copier le lien' }).click()
    await expect(page.getByText('Lien copié.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/reglages`)
  })
})
