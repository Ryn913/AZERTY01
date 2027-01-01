import { expect, test } from '@playwright/test'
import { answerFunction, fakeServer, signInWithGoogle, USER_ID } from './fakeServer'

test('commencer l’essai, puis retrouver sa date de fin', async ({ page }) => {
  const { rows } = await fakeServer(page)
  const family = {
    id: 'groupe',
    name: 'Famille Exemple',
    owner_id: USER_ID,
    trial_ends_at: null as string | null,
    family_members: [{ user_id: USER_ID, profiles: { display_name: 'Exemple' } }],
  }
  Object.assign(rows, { profiles: [{ display_name: 'Exemple' }], consents: [{ id: 1 }], families: [family] })
  const end = new Date(Date.now() + 7 * 24 * 60 * 60_000)
  const started = await answerFunction(page, 'start_trial', end.toISOString())
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await page.getByRole('link', { name: 'Ma famille' }).click()

  await page.getByRole('button', { name: 'Commencer l’essai' }).dblclick()
  await expect(page.getByText('L’essai a commencé.')).toBeInViewport()
  expect(started).toEqual([{ family_id: 'groupe' }])

  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(end)
  family.trial_ends_at = end.toISOString()
  await page.reload()
  await expect(page.getByText(date)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Commencer l’essai' })).toBeHidden()

  // Une fois fini, le groupe est toujours là.
  family.trial_ends_at = new Date(Date.now() - 1000).toISOString()
  await page.reload()
  await expect(page.getByText('Rien n’a été prélevé ni effacé.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Famille Exemple' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Inviter un proche' })).toBeVisible()
})
