import { expect, test } from '@playwright/test'
import { fakeServer, signIn } from './fakeServer'

test('de la première visite au groupe créé', async ({ page }) => {
  const { writes } = await fakeServer(page)
  const tab = page.getByRole('link', { name: 'Ma famille' })
  await page.goto('/')
  await tab.click()
  await expect(page).toHaveURL('/famille')
  await expect(page.getByText('Un groupe réunit jusqu’à 6 proches')).toBeVisible()

  // Mène directement à la partie « Compte », tout en bas des réglages.
  await page.getByRole('link', { name: 'Se connecter' }).click()
  await expect(page.getByRole('heading', { name: 'Compte' })).toBeFocused()
  await expect(signIn(page)).toBeInViewport()
  await signIn(page).click()
  await page.getByRole('link', { name: 'Accepter' }).click()

  await tab.click()
  await page.getByRole('link', { name: 'Continuer' }).click()
  await page.getByLabel('Prénom').fill('Exemple')
  await page.getByLabel('J’ai au moins 15 ans.').check()
  await page.getByLabel('J’accepte que ces informations').check()
  await page.getByRole('button', { name: 'Accepter et continuer' }).click()
  await expect(page.getByText('C’est enregistré.')).toBeInViewport()

  await tab.click()
  const create = page.getByRole('button', { name: 'Créer le groupe' })
  await create.click()
  expect(writes).toEqual(['POST consents', 'POST profiles'])

  // Internet coupe pendant la première demande. Le mode hors ligne n'arrêterait pas la fausse base.
  await page.context().route('**/rpc/create_family', (route) => route.abort('internetdisconnected'), { times: 1 })
  await page.getByLabel('Nom du groupe').fill('Famille Exemple')
  await create.click()
  await expect(page.getByText('La création du groupe n’est pas confirmée.')).toBeVisible()
  await create.dblclick()

  await expect(page.getByText('Le groupe est créé.')).toBeInViewport()
  expect(writes.slice(2)).toEqual(['POST create_family'])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Famille Exemple' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveText([
    'Exemple (moi)Propriétaire du groupe',
  ])
  await expect(page.getByText('Il reste 5 places sur 6.')).toBeVisible()

  // Après la déconnexion, le groupe n'est plus visible sur cet appareil.
  await page.getByRole('link', { name: 'Réglages' }).click()
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(page.getByText('Cet appareil est déconnecté.')).toBeVisible()
  await tab.click()
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible()
  await expect(page.getByText('Famille Exemple')).toBeHidden()
})
