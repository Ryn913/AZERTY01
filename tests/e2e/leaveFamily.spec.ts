import { expect, test } from '@playwright/test'
import { answerFunction, fakeServer, signInWithGoogle, USER_ID } from './fakeServer'

const member = (user_id: string, name: string) => ({ user_id, profiles: { display_name: name } })
const me = member(USER_ID, 'Exemple')
const other = member('autre', 'Autre exemple')
const group = (owner_id: string, family_members: unknown[]) => ({
  id: 'groupe',
  name: 'Famille Exemple',
  owner_id,
  trial_ends_at: null,
  family_members,
})
const account = { profiles: [{ display_name: 'Exemple' }], consents: [{ id: 1 }] }

test('le propriétaire retire un membre, donne le groupe, puis part', async ({ page }) => {
  const { rows } = await fakeServer(page)
  const third = member('troisieme', 'Troisième exemple')
  Object.assign(rows, account, { families: [group(USER_ID, [me, other, third])] })
  const removed = await answerFunction(page, 'remove_member', null)
  const given = await answerFunction(page, 'transfer_family', null)
  const left = await answerFunction(page, 'leave_family', null)
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await page.getByRole('link', { name: 'Ma famille' }).click()
  const members = page.getByRole('main').getByRole('listitem')
  await expect(members).toHaveCount(3)

  await page.getByText('Retirer un membre', { exact: true }).click()
  // Sans choix, le navigateur demande de choisir et rien ne part.
  await page.getByRole('button', { name: 'Continuer' }).click()
  expect(removed).toEqual([])
  await page.getByRole('radio', { name: 'Troisième exemple' }).check()
  rows.families = [group(USER_ID, [me, other])]
  await page.getByRole('button', { name: 'Retirer Troisième exemple' }).dblclick()
  await expect(page.getByText('Troisième exemple ne fait plus partie du groupe.')).toBeInViewport()
  await expect(members).toHaveCount(2)
  expect(removed).toEqual([{ family_id: 'groupe', user_id: 'troisieme' }])

  await page.getByText('Donner le groupe à un autre membre', { exact: true }).click()
  await page.getByRole('radio', { name: 'Autre exemple' }).check()
  rows.families = [group('autre', [me, other])]
  await page.getByRole('button', { name: 'Donner le groupe à Autre exemple' }).click()
  await expect(page.getByText('Autre exemple est maintenant propriétaire du groupe.')).toBeInViewport()
  expect(given).toEqual([{ family_id: 'groupe', new_owner_id: 'autre' }])

  await page.locator('summary', { hasText: 'Quitter le groupe' }).click()
  rows.families = []
  await page.getByRole('button', { name: 'Quitter le groupe' }).click()
  await expect(page.getByText('Le départ est enregistré.')).toBeInViewport()
  await expect(page.getByText('Famille Exemple')).toBeHidden()
  expect(left).toEqual([{ family_id: 'groupe' }])
})

test('supprimer le groupe demande d’ouvrir, de lire, puis de confirmer', async ({ page }) => {
  const { rows } = await fakeServer(page)
  Object.assign(rows, account, { families: [group(USER_ID, [me])] })
  const deleted = await answerFunction(page, 'delete_family', null)
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await page.getByRole('link', { name: 'Ma famille' }).click()

  const confirm = page.getByRole('button', { name: 'Supprimer définitivement' })
  await expect(page.getByText('Supprimer le groupe', { exact: true })).toBeVisible()
  await expect(confirm).toBeHidden()
  await page.getByText('Supprimer le groupe', { exact: true }).click()
  await expect(page.getByText('Il ne sera pas possible de les retrouver.')).toBeVisible()
  expect(deleted).toEqual([])
  rows.families = []
  await confirm.click()
  await expect(page.getByText('Le groupe est supprimé.')).toBeInViewport()
  await expect(page.getByLabel('Nom du groupe')).toBeVisible()
  expect(deleted).toEqual([{ family_id: 'groupe' }])
})
