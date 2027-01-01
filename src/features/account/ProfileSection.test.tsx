import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../../lib/queryClient'
import { ProfileSection } from './ProfileSection'

// Le vrai client Supabase, avec de fausses réponses : les demandes envoyées sont donc les vraies.
const answer = vi.hoisted(() => vi.fn<(request: string, body: unknown) => unknown>())
vi.mock('../../lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  const client = createClient('https://base-fictive.invalid', 'exemple', {
    global: {
      fetch: async (input, init) => {
        const { pathname, search } = new URL(input as string)
        const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
        const result = await answer(`${init?.method} ${pathname}${decodeURIComponent(search)}`, body)
        return result instanceof Response ? result : Response.json(result ?? null)
      },
    },
  })
  return { getSupabase: () => client }
})

const USER_ID = '00000000-0000-0000-0000-000000000001'
const READ_PROFILE = `GET /rest/v1/profiles?select=display_name&id=eq.${USER_ID}`
const READ_CONSENT =
  'GET /rest/v1/consents?select=id&type=eq.account&version=eq.2027-01-01&withdrawn_at=is.null'
const SAVE_CONSENT = 'POST /rest/v1/consents'
const SAVE_PROFILE = 'POST /rest/v1/profiles?on_conflict=id'
const WITHDRAW = 'PATCH /rest/v1/consents?type=eq.account&withdrawn_at=is.null'
const ERASE = 'POST /rest/v1/rpc/cancel_sign_up'

const failure = (code = 'XX000', status = 500) =>
  Response.json({ code, message: 'Exemple de panne', details: null, hint: null }, { status })

/** Ce que la base répond. Une fonction peut simuler une panne. */
let base: Record<string, () => unknown>
const onErased = vi.fn()

beforeEach(() => {
  base = { [READ_PROFILE]: () => [], [READ_CONSENT]: () => [] }
  answer.mockImplementation((request) => base[request]?.())
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function open() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ProfileSection userId={USER_ID} onErased={onErased} />
    </QueryClientProvider>,
  )
}

function openWithConsent() {
  base[READ_PROFILE] = () => [{ display_name: 'Exemple' }]
  base[READ_CONSENT] = () => [{ id: 1 }]
  open()
}

/** Ce que l'application a demandé d'enregistrer, de changer ou d'effacer. */
const writes = () => answer.mock.calls.filter(([request]) => !request.startsWith('GET'))
const firstName = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Prénom' })
const boxes = () => screen.getAllByRole<HTMLInputElement>('checkbox')
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

async function fillIn(name = ' Exemple ') {
  fireEvent.change(await firstName(), { target: { value: name } })
  boxes().forEach((box) => fireEvent.click(box))
}

test('première connexion : rien n’est coché ni rempli d’avance', async () => {
  open()
  expect((await firstName()).value).toBe('')
  expect(boxes().map((box) => box.checked)).toEqual([false, false])
  screen.getByRole('checkbox', { name: 'J’ai au moins 15 ans.' })
  screen.getByRole('checkbox', { name: /^J’accepte que ces informations soient enregistrées/ })
  expect(writes()).toEqual([])
})

test.each([
  ['sans l’âge', 0],
  ['sans l’accord', 1],
])('%s, rien n’est enregistré', async (_case, missing) => {
  open()
  await fillIn()
  fireEvent.click(boxes()[missing]!)
  click('Accepter et continuer')
  await Promise.resolve()
  expect(writes()).toEqual([])
})

test('un prénom fait d’espaces est refusé', async () => {
  open()
  await fillIn('   ')
  click('Accepter et continuer')
  await Promise.resolve()
  expect(writes()).toEqual([])
  expect((await firstName()).value).toBe('')
})

test('accepter enregistre l’accord, puis le prénom', async () => {
  open()
  await fillIn()
  click('Accepter et continuer')

  const message = await screen.findByText('C’est enregistré.')
  expect(document.activeElement).toBe(message)
  screen.getByText('Exemple')
  expect(writes()).toEqual([
    [SAVE_CONSENT, { type: 'account', version: '2027-01-01' }],
    [SAVE_PROFILE, { display_name: 'Exemple' }],
  ])
})

test('sans accord enregistré, le prénom n’est pas envoyé', async () => {
  base[SAVE_CONSENT] = failure
  open()
  await fillIn()
  click('Accepter et continuer')

  await screen.findByText('L’enregistrement n’a pas abouti.', { exact: false })
  expect(writes().map(([request]) => request)).toEqual([SAVE_CONSENT])
  expect((await firstName()).value).toBe(' Exemple ')
})

test('réessayer après une coupure : l’accord déjà enregistré ne bloque pas', async () => {
  base[SAVE_PROFILE] = failure
  open()
  await fillIn()
  click('Accepter et continuer')
  await screen.findByText('L’enregistrement n’a pas abouti.', { exact: false })

  base[SAVE_CONSENT] = () => failure('23505', 409)
  base[SAVE_PROFILE] = () => null
  click('Accepter et continuer')
  await screen.findByText('C’est enregistré.')
})

test('accord enregistré mais pas le prénom : les redemande', async () => {
  base[READ_CONSENT] = () => [{ id: 1 }]
  open()
  expect((await firstName()).value).toBe('')
  screen.getByRole('button', { name: 'Accepter et continuer' })
})

test('refuser n’enregistre rien et efface le compte', async () => {
  open()
  await fillIn()
  click('Refuser et effacer le compte')

  await waitFor(() => expect(onErased).toHaveBeenCalledOnce())
  expect(writes().map(([request]) => request)).toEqual([ERASE])
})

test('si le compte n’a pas pu être effacé, le dit', async () => {
  base[ERASE] = failure
  open()
  await firstName()
  click('Refuser et effacer le compte')

  await screen.findByText('Le compte n’a pas pu être effacé.', { exact: false })
  expect(onErased).not.toHaveBeenCalled()
})

test('retirer l’accord, puis le redonner', async () => {
  openWithConsent()
  fireEvent.click(await screen.findByText('Retirer l’accord', { selector: 'summary' }))
  click('Retirer l’accord')

  const message = await screen.findByText('L’accord est retiré.', { exact: false })
  expect(document.activeElement).toBe(message)
  expect(writes()).toEqual([[WITHDRAW, { withdrawn_at: expect.any(String) as unknown }]])

  // Le compte a déjà servi : il ne s'efface pas d'ici.
  expect(screen.queryByRole('button', { name: /Refuser/ })).toBeNull()
  expect((await firstName()).value).toBe('Exemple')
  expect(boxes().map((box) => box.checked)).toEqual([false, false])

  await fillIn('Exemple 2')
  click('Accepter et continuer')
  await screen.findByText('C’est enregistré.')
  screen.getByText('Exemple 2')
  expect(screen.queryByText('L’accord est retiré.', { exact: false })).toBeNull()
})

test('si le retrait échoue, l’accord reste affiché', async () => {
  base[WITHDRAW] = failure
  openWithConsent()
  fireEvent.click(await screen.findByText('Retirer l’accord', { selector: 'summary' }))
  click('Retirer l’accord')

  await screen.findByText('L’accord n’a pas pu être retiré.', { exact: false })
  screen.getByText('Exemple')
})

test('base en panne : ne demande pas un accord peut-être déjà donné', async () => {
  base[READ_CONSENT] = failure
  open()
  await screen.findByText('Impossible de lire le prénom et l’accord pour le moment.')
  expect(screen.queryByRole('textbox')).toBeNull()

  let answerNow: (rows: unknown[]) => void = () => undefined
  base[READ_CONSENT] = () => new Promise<unknown[]>((resolve) => (answerNow = resolve))
  const retry = screen.getByRole('button', { name: 'Réessayer' })
  fireEvent.click(retry)
  await waitFor(() => expect(retry.textContent).toBe('Nouvel essai…'))
  answerNow([])
  await firstName()
})
