import { expect, test, type Page } from '@playwright/test'
import { fakeServer, signInWithGoogle, USER_ID } from './fakeServer'

type Item = { id: string; label: string; checked_at: string | null; created_at: string }

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

/**
 * Une liste gardée comme dans la vraie base, commune à tous les téléphones du test.
 * `network.isDown` coupe le réseau d'un seul téléphone.
 */
async function shareList(page: Page, items: Item[]) {
  const network = { isDown: false }
  await page.context().route(/\/rest\/v1\/shopping_items/, (route) => {
    if (network.isDown) return route.abort('internetdisconnected')
    const method = route.request().method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (method === 'GET') return route.fulfill({ json: items, headers })
    if (method === 'POST') {
      const { id, label } = route.request().postDataJSON() as Item
      items.push({ id, label, checked_at: null, created_at: new Date().toISOString() })
      return route.fulfill({ json: [{ id }], headers })
    }
    const id = new URL(route.request().url()).searchParams.get('id')?.replace('eq.', '')
    const index = items.findIndex((item) => item.id === id)
    if (method === 'DELETE') items.splice(index, 1)
    else items[index]!.checked_at = (route.request().postDataJSON() as Item).checked_at
    return route.fulfill({ json: [{ id }], headers })
  })
  return network
}

async function openList(page: Page, items: Item[]) {
  const { rows } = await fakeServer(page)
  const network = await shareList(page, items)
  Object.assign(rows, {
    profiles: [{ display_name: 'Exemple' }],
    consents: [{ id: 1 }],
    families: [
      {
        id: 'groupe',
        name: 'Famille Exemple',
        owner_id: USER_ID,
        trial_ends_at: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
        family_members: [{ user_id: USER_ID, profiles: { display_name: 'Exemple' } }],
      },
    ],
  })
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await page.getByRole('link', { name: 'Ma famille' }).click()
  await page.getByRole('link', { name: 'Ouvrir les courses' }).click()
  return network
}

test('deux téléphones font les courses ensemble, même avec une coupure', async ({ page, browser }) => {
  const items: Item[] = []
  const network = await openList(page, items)
  const field = page.getByLabel('Ajouter un article')
  for (const label of ['Article 1', 'Article 2', 'Article 3']) {
    await field.fill(label)
    await field.press('Enter')
    await expect(page.getByRole('checkbox', { name: label })).toBeVisible()
    await expect(field).toHaveValue('')
  }
  await expect(field).toBeFocused()

  const otherContext = await browser.newContext()
  const other = await otherContext.newPage()
  await openList(other, items)
  // Chacun coche son article au même moment.
  await Promise.all([
    page.getByRole('checkbox', { name: 'Article 1' }).check(),
    other.getByRole('checkbox', { name: 'Article 2' }).check(),
  ])
  // Sans rien toucher, chaque téléphone voit les deux. Le dernier article reste en haut.
  for (const phone of [page, other]) {
    await expect(phone.getByRole('checkbox', { name: 'Article 1' })).toBeChecked({ timeout: 12_000 })
    await expect(phone.getByRole('checkbox', { name: 'Article 2' })).toBeChecked({ timeout: 12_000 })
    await expect(phone.getByRole('listitem').filter({ hasText: 'Retirer' }).first()).toContainText('Article 3')
  }

  // Le réseau se coupe au magasin : la liste reste, et le changement non enregistré est signalé.
  network.isDown = true
  await page.getByRole('checkbox', { name: 'Article 3' }).click()
  await expect(page.getByText('Ce changement n’est pas confirmé.')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Article 3' })).not.toBeChecked()
  network.isDown = false
  await page.getByRole('checkbox', { name: 'Article 3' }).click()
  await expect(page.getByRole('checkbox', { name: 'Article 3' })).toBeChecked()
  await expect(page.getByText('Ce changement n’est pas confirmé.')).toBeHidden()

  await page.getByRole('button', { name: /Retirer.*Article 2/ }).click()
  await expect(page.getByText(/Article 2.*est retiré/)).toBeVisible()
  expect(items.map(({ label }) => label)).toEqual(['Article 1', 'Article 3'])
  await otherContext.close()
})
