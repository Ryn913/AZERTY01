import { expect, test } from '@playwright/test'
import { fakeServer, signInWithGoogle, USER_ID } from './fakeServer'

test('remplir le planning pendant l’essai, puis seulement le lire', async ({ page }) => {
  await page.clock.setFixedTime('2027-02-10T12:00:00Z')
  const { rows } = await fakeServer(page)
  const family = {
    id: 'groupe',
    name: 'Famille Exemple',
    owner_id: USER_ID,
    trial_ends_at: null as string | null,
    family_members: [
      { user_id: USER_ID, profiles: { display_name: 'Exemple' } },
      { user_id: 'proche', profiles: { display_name: 'Exemple 2' } },
    ],
  }
  Object.assign(rows, { profiles: [{ display_name: 'Exemple' }], consents: [{ id: 1 }], families: [family] })
  // La fausse base garde les repas comme la vraie : un champ absent ne change pas.
  const meals: Record<string, object> = {}
  await page.context().route(/\/rest\/v1\/iftar_meals/, (route) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }
    if (route.request().method() === 'GET') return route.fulfill({ json: Object.values(meals), headers })
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { date: string }
      meals[body.date] = { cook_id: null, menu: null, ...meals[body.date], ...body }
    }
    return route.fulfill({ status: 204, headers })
  })

  // Sans compte, l'écran dit à quoi il sert.
  await page.goto('/iftar')
  await expect(page.getByText('Toute la famille voit le même planning.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible()

  // Sans Premium, il se lit seulement.
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await page.getByRole('link', { name: 'Ma famille' }).click()
  await page.getByRole('link', { name: 'Ouvrir le planning' }).click()
  await expect(page.getByText('Remplir le planning fait partie du Premium.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'mercredi 10 février' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Prévoir/ })).toHaveCount(0)

  // Pendant l'essai
  family.trial_ends_at = '2027-02-15T12:00:00Z'
  await page.reload()
  await page.getByRole('button', { name: 'Prévoir le repas du mercredi 10 février' }).click()
  await page.getByLabel('Qui cuisine').selectOption('Exemple 2')
  await page.getByLabel('Menu').fill('Menu exemple')
  await page.getByRole('button', { name: 'Enregistrer' }).dblclick()
  await expect(page.getByText('C’est enregistré.')).toBeInViewport()
  await page.reload()
  await expect(page.getByText('Menu exemple')).toBeVisible()
  await expect(page.getByText('Cuisine : Exemple 2')).toBeVisible()

  // Après l'essai, rien n'est effacé.
  family.trial_ends_at = '2027-02-10T11:00:00Z'
  await page.reload()
  await expect(page.getByText('L’essai gratuit est fini.')).toBeVisible()
  await expect(page.getByText('Menu exemple')).toBeVisible()
  await expect(page.getByRole('button', { name: /Modifier|Prévoir/ })).toHaveCount(0)
})
