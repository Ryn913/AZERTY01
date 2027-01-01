import { expect, test, type Page } from '@playwright/test'
import { fakeServer, signInWithGoogle, USER_ID } from './fakeServer'

type Part = { part_number: number; assigned_to: string; completed_at: string | null }
type Goal = { id: string; goal_parts: Part[] }

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}
/** Le proche qui utilise le deuxième téléphone. */
const RELATIVE_ID = '00000000-0000-0000-0000-000000000002'

/**
 * Un objectif gardé comme dans la vraie base, commun à tous les téléphones du test :
 * une part n'a qu'une personne. `userId` est la personne qui tient ce téléphone.
 */
async function shareGoal(page: Page, goals: Goal[], userId: string) {
  await page.context().route(/\/rest\/v1\/goals/, (route) => {
    const method = route.request().method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (method === 'GET') return route.fulfill({ json: goals, headers })
    goals.push({ ...(route.request().postDataJSON() as Goal), goal_parts: [] })
    return route.fulfill({ status: 201, headers })
  })
  await page.context().route(/\/rest\/v1\/goal_parts/, (route) => {
    const method = route.request().method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const parts = goals[0]!.goal_parts
    if (method === 'POST') {
      const { part_number } = route.request().postDataJSON() as Part
      if (parts.some((part) => part.part_number === part_number)) {
        return route.fulfill({ status: 409, json: { code: '23505', message: 'Exemple' }, headers })
      }
      parts.push({ part_number, assigned_to: userId, completed_at: null })
      return route.fulfill({ json: [{ part_number }], headers })
    }
    const number = Number(new URL(route.request().url()).searchParams.get('part_number')?.replace('eq.', ''))
    const index = parts.findIndex((part) => part.part_number === number && part.assigned_to === userId)
    if (index < 0) return route.fulfill({ json: [], headers })
    if (method === 'DELETE') parts.splice(index, 1)
    else parts[index]!.completed_at = (route.request().postDataJSON() as Part).completed_at
    return route.fulfill({ json: [{ part_number: number }], headers })
  })
}

async function openFamily(page: Page, goals: Goal[], userId: string) {
  const { rows } = await fakeServer(page, userId)
  await shareGoal(page, goals, userId)
  Object.assign(rows, {
    profiles: [{ display_name: 'Exemple' }],
    consents: [{ id: 1 }],
    families: [
      {
        id: 'groupe',
        name: 'Famille Exemple',
        owner_id: USER_ID,
        trial_ends_at: null,
        family_members: [
          { user_id: USER_ID, profiles: { display_name: 'Exemple' } },
          { user_id: RELATIVE_ID, profiles: { display_name: 'Proche' } },
        ],
      },
    ],
  })
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()
  await page.getByRole('link', { name: 'Ma famille' }).click()
  await page.getByRole('link', { name: 'Ouvrir l’objectif commun' }).click()
}

test('deux téléphones se répartissent les juz et avancent ensemble', async ({ page, browser }) => {
  // L’écran se relit toutes les 30 secondes, et ce parcours attend une relecture.
  test.setTimeout(120_000)
  const goals: Goal[] = []
  await openFamily(page, goals, USER_ID)
  await page.getByRole('button', { name: 'Créer l’objectif' }).click()
  await expect(page.getByText('L’objectif est créé.')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Libre' })).toHaveCount(30)

  const otherContext = await browser.newContext()
  const other = await otherContext.newPage()
  await openFamily(other, goals, RELATIVE_ID)
  await expect(other.getByRole('button', { name: 'Prendre Juz 1', exact: true })).toBeVisible()
  await expect(other.getByText('Modifier ou supprimer')).toBeHidden()

  // Les deux veulent le premier juz : une seule personne l'obtient.
  await page.getByRole('button', { name: 'Prendre Juz 1', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /Juz 1 / })).toBeFocused()
  await other.getByRole('button', { name: 'Prendre Juz 1', exact: true }).click()
  await expect(other.getByText('Un proche vient de prendre cette part.')).toBeVisible()
  await expect(other.getByText('Pris par Exemple')).toBeVisible()
  expect(goals[0]!.goal_parts).toHaveLength(1)

  // Le proche en prend un autre et le coche. Le premier téléphone le voit sans rien toucher.
  await other.getByRole('button', { name: 'Prendre Juz 2', exact: true }).click()
  await other.getByRole('checkbox', { name: /Juz 2 / }).check()
  await expect(other.getByText('Le groupe a lu 1 sur 30 juz.')).toBeVisible()
  await expect(page.getByText('Lu par Proche')).toBeVisible({ timeout: 35_000 })
  await expect(page.getByText('Le groupe a lu 1 sur 30 juz.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Prendre Juz 2', exact: true })).toBeHidden()

  // À la prochaine ouverture, chacun retrouve ses parts.
  await page.getByRole('link', { name: 'Ma famille' }).click()
  await page.getByRole('link', { name: 'Ouvrir l’objectif commun' }).click()
  await expect(page.getByRole('radio', { name: 'Mes parts' })).toBeChecked()
  await expect(page.getByRole('listitem').filter({ hasText: 'Juz' })).toHaveCount(1)
  await otherContext.close()
})
