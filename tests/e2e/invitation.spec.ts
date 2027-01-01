import { expect, test } from '@playwright/test'
import { answerFunction, fakeServer, signIn, signInWithGoogle, USER_ID } from './fakeServer'

const TOKEN = 'a1'.repeat(16)
const member = { user_id: USER_ID, profiles: { display_name: 'Exemple' } }
const family = {
  id: 'exemple',
  name: 'Famille Exemple',
  owner_id: USER_ID,
  trial_ends_at: null,
  family_members: [member],
}

test('inviter : partager le lien en deux gestes, le copier, puis l’annuler', async ({ page, baseURL, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => {
    navigator.share = (data) => {
      document.title = `Partagé : ${data?.text} ${data?.url}`
      return Promise.resolve()
    }
  })
  const { rows } = await fakeServer(page)
  Object.assign(rows, { profiles: [{ display_name: 'Exemple' }], consents: [{ id: 1 }], families: [family] })
  const created = await answerFunction(page, 'create_invitation', TOKEN)
  const revoked = await answerFunction(page, 'revoke_invitation', null)
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()

  await page.getByRole('link', { name: 'Ma famille' }).click()
  rows.invitations = [{ id: 'lien-1', expires_at: '2027-02-08T12:00:00+00:00' }]
  await page.getByRole('button', { name: 'Inviter un proche' }).dblclick()
  const link = `${baseURL}/rejoindre#${TOKEN}`
  await expect(page).toHaveTitle(`Partagé : Invitation au groupe « Famille Exemple » sur Ramadan en famille : ${link}`)
  expect(created).toEqual([{ family_id: 'exemple' }])

  await page.getByRole('button', { name: 'Copier le lien' }).click()
  await expect(page.getByText('Lien copié.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)

  await page.getByText('Annuler les liens envoyés').click()
  await page.getByRole('button', { name: 'Annuler les liens' }).click()
  await expect(page.getByText('Les liens envoyés sont annulés.')).toBeInViewport()
  expect(revoked).toEqual([{ invitation_id: 'lien-1' }])
})

test('rejoindre : du lien reçu au groupe, sans perdre l’invitation', async ({ page }) => {
  // Le jeton du lien ne doit jamais partir vers le site ni vers Google.
  const addresses: string[] = []
  page.on('request', (request) => addresses.push(request.url(), request.headers().referer ?? ''))
  const { writes, rows } = await fakeServer(page)
  const previews = await answerFunction(page, 'preview_invitation', {
    family_name: 'Famille Exemple',
    invited_by: 'Exemple 1',
  })
  const accepted = await answerFunction(page, 'accept_invitation', { family_id: 'exemple' })

  await page.goto(`/rejoindre#${TOKEN}`)
  const invitation = page.getByText('Exemple 1 invite à rejoindre le groupe Famille Exemple.')
  await expect(invitation).toBeVisible()
  await signIn(page).click()
  await page.getByRole('link', { name: 'Accepter' }).click()

  await expect(page).toHaveURL('/rejoindre')
  await expect(invitation).toBeVisible()
  await page.getByLabel('Prénom').fill('Exemple 2')
  await page.getByLabel('J’ai au moins 15 ans.').check()
  await page.getByLabel('J’accepte que ces informations').check()
  await page.getByRole('button', { name: 'Accepter et continuer' }).click()

  rows.families = [{ ...family, owner_id: 'autre', family_members: [{ ...member, user_id: 'autre' }, member] }]
  const join = page.getByRole('button', { name: 'Rejoindre le groupe' })
  await expect(join).toBeInViewport()
  await join.dblclick()
  await expect(page.getByText('Bienvenue dans le groupe Famille Exemple.')).toBeInViewport()
  await page.getByRole('link', { name: 'Voir le groupe' }).click()
  await expect(page.getByText('Il reste 4 places sur 6.')).toBeVisible()
  await expect(page.getByText('Pour inviter un proche, demander à Exemple.')).toBeVisible()

  expect(writes).toEqual(['POST consents', 'POST profiles'])
  expect(accepted).toEqual([{ token: TOKEN }])
  expect(previews).toEqual([{ token: TOKEN }, { token: TOKEN }])
  expect(addresses.filter((address) => address.includes(TOKEN))).toEqual([])
})

test('groupe complet et lien expiré : des messages clairs', async ({ page }) => {
  const { rows } = await fakeServer(page)
  Object.assign(rows, { profiles: [{ display_name: 'Exemple' }], consents: [{ id: 1 }] })
  await signInWithGoogle(page)
  await expect(page.getByText('Prénom : Exemple')).toBeVisible()

  await answerFunction(page, 'preview_invitation', { family_name: 'Famille Exemple', invited_by: 'Exemple 1' })
  await answerFunction(page, 'accept_invitation', { code: 'FAMILY_FULL', message: 'Exemple' }, 400)
  await page.goto(`/rejoindre#${TOKEN}`)
  await page.getByRole('button', { name: 'Rejoindre le groupe' }).click()
  await expect(page.getByText('Ce groupe est complet')).toBeVisible()

  await answerFunction(page, 'preview_invitation', { code: 'INVITATION_INVALID', message: 'Exemple' }, 400)
  await page.reload()
  await expect(page.getByText('n’est pas valable ou a expiré')).toBeVisible()
  await expect(signIn(page)).toBeHidden()
})

test.describe('dans Instagram', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 385.0.0.0',
    permissions: ['clipboard-read', 'clipboard-write'],
  })

  test('le lien à ouvrir ailleurs contient bien l’invitation', async ({ page, baseURL }) => {
    await fakeServer(page)
    await answerFunction(page, 'preview_invitation', { family_name: 'Famille Exemple', invited_by: 'Exemple 1' })
    await page.goto(`/rejoindre#${TOKEN}`)
    await page.getByRole('button', { name: 'Copier le lien' }).click()
    await expect(page.getByText('Lien copié.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/rejoindre#${TOKEN}`)
  })
})
