import { expect, test, type Page, type Route } from '@playwright/test'

const DATABASE = 'https://base-fictive.invalid'
const SESSION_KEY = 'sb-base-fictive-auth-token'
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

const session = {
  access_token: 'exemple-acces',
  refresh_token: 'exemple-suite',
  token_type: 'bearer',
  expires_in: 3600,
  user: { id: '00000000-0000-0000-0000-000000000001', email: 'exemple@exemple.test' },
}

/** Fausse base et fausse page de Google. Note les demandes de connexion et les changements reçus par la base. */
async function fakeServer(page: Page) {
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
      return route.fulfill({ json: session, headers: cors })
    }
    const table = url.pathname.split('/').pop() ?? ''
    const method = route.request().method()
    if (method === 'GET') return route.fulfill({ json: rows[table] ?? [], headers: cors })
    if (method !== 'OPTIONS') {
      writes.push(`${method} ${table}`)
      // Retirer l'accord : il n'y a plus d'accord actif à lire.
      rows[table] = method === 'PATCH' ? [] : [{ id: 1, ...(route.request().postDataJSON() as object) }]
    }
    return route.fulfill({ status: 204, headers: cors })
  })
  return { calls, writes }
}

async function signInWithGoogle(page: Page) {
  await page.goto('/reglages')
  await signIn(page).click()
  await page.getByRole('link', { name: 'Accepter' }).click()
}

const signIn = (page: Page) => page.getByRole('button', { name: 'Se connecter avec Google' })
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
