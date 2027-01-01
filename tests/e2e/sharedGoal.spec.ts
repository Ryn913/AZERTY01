import { expect, test, type Page } from '@playwright/test'
import { fakeServer, signInWithGoogle, USER_ID } from './fakeServer'

type Part = { part_number: number; assigned_to: string; completed_at: string | null }
type Goal = { id: string; is_active: boolean; goal_parts: Part[] }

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
    const is_active = !goals.some((goal) => goal.is_active)
    goals.push({ ...(route.request().postDataJSON() as Goal), is_active, goal_parts: [] })
    return route.fulfill({ status: 201, headers })
  })
  await page.context().route(/\/rest\/v1\/rpc\/set_active_goal/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const { goal_id } = route.request().postDataJSON() as { goal_id: string }
    for (const goal of goals) goal.is_active = goal.id === goal_id
    return route.fulfill({ status: 204, headers })
  })
  await page.context().route(/\/rest\/v1\/goal_parts/, (route) => {
    const method = route.request().method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const sent = (method === 'DELETE' ? {} : route.request().postDataJSON()) as Partial<Part & { goal_id: string }>
    const query = new URL(route.request().url()).searchParams
    const goalId = sent.goal_id ?? query.get('goal_id')?.replace('eq.', '')
    const parts = goals.find((goal) => goal.id === goalId)!.goal_parts
    if (method === 'POST') {
      const part_number = sent.part_number!
      if (parts.some((part) => part.part_number === part_number)) {
        return route.fulfill({ status: 409, json: { code: '23505', message: 'Exemple' }, headers })
      }
      parts.push({ part_number, assigned_to: userId, completed_at: null })
      return route.fulfill({ json: [{ part_number }], headers })
    }
    const number = Number(query.get('part_number')?.replace('eq.', ''))
    const index = parts.findIndex((part) => part.part_number === number && part.assigned_to === userId)
    if (index < 0) return route.fulfill({ json: [], headers })
    if (method === 'DELETE') parts.splice(index, 1)
    else parts[index]!.completed_at = sent.completed_at ?? null
    return route.fulfill({ json: [{ part_number: number }], headers })
  })
}

async function openFamily(page: Page, goals: Goal[], userId: string, trialEndsAt: string | null = null) {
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
        trial_ends_at: trialEndsAt,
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
  return rows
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

test('plusieurs objectifs pendant l’essai, puis le choix de celui qui reste modifiable', async ({ page }) => {
  const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60_000).toISOString()
  const goals: Goal[] = []
  const rows = await openFamily(page, goals, USER_ID, inDays(3))
  await page.getByRole('button', { name: 'Créer l’objectif' }).click()
  await page.getByRole('button', { name: 'Ajouter un objectif commun' }).click()
  const form = page.getByRole('heading', { name: 'Nouvel objectif commun' }).locator('..')
  await form.getByLabel('Nom de l’objectif').fill('Deuxième exemple')
  await form.getByRole('button', { name: 'Créer l’objectif' }).click()
  const first = page.getByRole('region', { name: 'Finir le Coran' })
  const second = page.getByRole('region', { name: 'Deuxième exemple' })
  await second.getByRole('button', { name: 'Prendre Juz 5' }).click()
  await expect(second.getByRole('checkbox', { name: /Juz 5 / })).toBeVisible()

  // L'essai se termine : rien ne disparaît, mais un seul objectif se modifie.
  rows.families = [{ ...(rows.families![0] as object), trial_ends_at: inDays(-1) }]
  await page.reload()
  await expect(second.getByText('Lecture seule.', { exact: true })).toBeVisible()
  await expect(second.getByText('À moi, pas encore lu')).toBeVisible()
  await expect(second.getByRole('checkbox')).toHaveCount(0)
  await expect(first.getByRole('button', { name: 'Prendre Juz 1', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ajouter un objectif commun' })).toBeHidden()

  await second.getByRole('button', { name: 'Garder celui-ci modifiable' }).click()
  await expect(page.getByText(/Deuxième exemple.*est maintenant l’objectif modifiable/)).toBeFocused()
  await second.getByRole('checkbox', { name: /Juz 5 / }).check()
  await expect(second.getByText('Le groupe a lu 1 sur 30 juz.')).toBeVisible()
  await expect(first.getByText('Lecture seule.', { exact: true })).toBeVisible()
  expect(goals).toHaveLength(2)
})
