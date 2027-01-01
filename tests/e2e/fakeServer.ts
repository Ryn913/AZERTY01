import { expect, type Page, type Route } from '@playwright/test'

const DATABASE = 'https://base-fictive.invalid'
/** Où le navigateur garde la session. */
export const SESSION_KEY = 'sb-base-fictive-auth-token'
export const USER_ID = '00000000-0000-0000-0000-000000000001'
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

const openSession = (userId: string) => ({
  access_token: 'exemple-acces',
  refresh_token: 'exemple-suite',
  token_type: 'bearer',
  expires_in: 3600,
  user: { id: userId, email: 'exemple@exemple.test' },
})

/**
 * Fausse base et fausse page de Google. Note les demandes de connexion et les changements reçus par la base.
 * `userId` est la personne qui se connecte.
 */
export async function fakeServer(page: Page, userId = USER_ID) {
  const calls: { path: string; body: unknown }[] = []
  const writes: string[] = []
  const rows: Record<string, unknown[]> = { profiles: [], consents: [] }
  await page.context().route(`${DATABASE}/**`, (route: Route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/auth/v1/authorize') {
      const back = url.searchParams.get('redirect_to')
      expect(url.searchParams.get('provider')).toBe('google')
      expect(url.searchParams.get('code_challenge')).toBeTruthy()
      return route.fulfill({
        contentType: 'text/html',
        body: `<h1>Fausse page Google</h1>
          <a href="${back}?code=exemple-code">Accepter</a>
          <a href="${back}?error=access_denied&error_description=Exemple">Refuser</a>`,
      })
    }
    if (url.pathname.startsWith('/auth/')) {
      calls.push({ path: url.pathname + url.search, body: route.request().postDataJSON() })
      return route.fulfill({ json: openSession(userId), headers: cors })
    }
    const table = url.pathname.split('/').pop() ?? ''
    const method = route.request().method()
    if (method === 'GET') return route.fulfill({ json: rows[table] ?? [], headers: cors })
    if (method !== 'OPTIONS') {
      writes.push(`${method} ${table}`)
      // Retirer l'accord : il n'y a plus d'accord actif à lire.
      if (table === 'create_family') {
        const { name } = route.request().postDataJSON() as { name: string }
        const member = { user_id: USER_ID, profiles: { display_name: 'Exemple' } }
        rows.families = [
          { id: 'exemple', name, owner_id: USER_ID, trial_ends_at: null, family_members: [member] },
        ]
      }
      rows[table] = method === 'PATCH' ? [] : [{ id: 1, ...(route.request().postDataJSON() as object) }]
    }
    return route.fulfill({ status: 204, headers: cors })
  })
  return { calls, writes, rows }
}

/** Remplace la réponse de la fausse base pour une fonction. Donne la liste des demandes reçues. */
export async function answerFunction(page: Page, name: string, json: unknown, status = 200) {
  const bodies: unknown[] = []
  await page.context().route(`${DATABASE}/rest/v1/rpc/${name}`, (route) => {
    if (route.request().method() === 'POST') bodies.push(route.request().postDataJSON())
    return route.fulfill({ status, json, headers: cors })
  })
  return bodies
}

export async function signInWithGoogle(page: Page) {
  await page.goto('/reglages')
  await signIn(page).click()
  await page.getByRole('link', { name: 'Accepter' }).click()
}

export const signIn = (page: Page) => page.getByRole('button', { name: 'Se connecter avec Google' })
