import { expect, test } from '@playwright/test'
import { fakeServer, signInWithGoogle } from './fakeServer'

test('de la première visite à la part du jour notée', async ({ page }) => {
  await page.clock.setFixedTime('2027-02-10T12:00:00Z')
  await fakeServer(page)
  // La fausse base garde un seul objectif. Les tests de l'écran couvrent les autres cas.
  let goal: Record<string, unknown> | undefined
  await page.context().route(/\/rest\/v1\/goal/, (route) => {
    const method = route.request().method()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }
    if (method === 'GET') return route.fulfill({ json: goal ? [goal] : [], headers })
    if (method === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>
      goal = goal ? { ...goal, goal_progress: [body] } : { ...body, goal_progress: [] }
    }
    return route.fulfill({ status: 204, headers })
  })

  // Sans compte, rien n'est caché : l'écran dit à quoi servent les objectifs.
  const openGoals = page.getByRole('link', { name: 'Ouvrir mes objectifs' })
  await page.goto('/')
  await openGoals.click()
  await expect(page).toHaveURL('/objectifs')
  await expect(page.getByText('personne d’autre ne les voit, même dans le groupe familial')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible()

  await signInWithGoogle(page)
  await page.getByLabel('Prénom').fill('Exemple')
  await page.getByLabel('J’ai au moins 15 ans.').check()
  await page.getByLabel('J’accepte que ces informations').check()
  await page.getByRole('button', { name: 'Accepter et continuer' }).click()
  await expect(page.getByText('C’est enregistré.')).toBeVisible()

  await page.getByRole('link', { name: 'Aujourd’hui' }).click()
  await openGoals.click()
  await page.getByLabel('Compter en').selectOption('pages')
  await page.getByLabel('Nom de l’objectif').fill('Livre exemple')
  await page.getByLabel('Nombre de pages à lire').fill('280')
  await page.getByRole('button', { name: 'Créer l’objectif' }).click()
  await expect(page.getByText('L’objectif est créé.')).toBeInViewport()

  // Le lendemain, l'écran d'accueil suffit : un seul geste.
  await page.clock.setFixedTime('2027-02-11T12:00:00Z')
  await page.goto('/')
  await expect(page.getByText('Part du jour : 11 pages.')).toBeVisible()
  await page.getByRole('button', { name: 'C’est lu' }).click()
  await expect(page.getByText('La part du jour est lue. Demain : 11 pages.')).toBeInViewport()
  await expect(page.getByRole('progressbar', { name: 'Livre exemple 11 sur 280 pages' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('La part du jour est lue.')).toBeVisible()

  // Après la déconnexion, l'objectif n'est plus visible sur cet appareil.
  await page.getByRole('link', { name: 'Réglages' }).click()
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(page.getByText('Cet appareil est déconnecté.')).toBeVisible()
  await page.getByRole('link', { name: 'Aujourd’hui' }).click()
  await expect(openGoals).toBeVisible()
  await expect(page.getByText('Livre exemple')).toBeHidden()
})
