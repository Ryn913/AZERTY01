import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import { FamilySection } from './FamilySection'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const person = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
const READ =
  'GET /rest/v1/families?select=id,name,owner_id,family_members!family_id(user_id,profiles(display_name))' +
  '&family_members.order=joined_at.asc'
const CREATE = 'POST /rest/v1/rpc/create_family'
const READ_LINKS =
  'GET /rest/v1/invitations?select=id,expires_at&revoked_at=is.null&expires_at=gt.*&order=expires_at.desc'
const CREATE_LINK = 'POST /rest/v1/rpc/create_invitation'
const REVOKE_LINK = 'POST /rest/v1/rpc/revoke_invitation'

const FAMILY_ID = 'ffffffff-0000-0000-0000-000000000000'
const TOKEN = 'a1'.repeat(16)
const LINK = `${window.location.origin}/rejoindre#${TOKEN}`

/** Un groupe fictif, dont la personne 1 est propriétaire. */
const family = (size: number, name = 'Famille Exemple') => ({
  id: FAMILY_ID,
  name,
  owner_id: person(1),
  family_members: Array.from({ length: size }, (_, i) => ({
    user_id: person(i + 1),
    profiles: { display_name: `Exemple ${i + 1}` },
  })),
})
const cutOff = () => {
  throw new TypeError('Failed to fetch')
}

/** Ce que la base répond. Une fonction peut simuler une panne. */
let base: Record<string, () => unknown>

beforeEach(() => {
  base = { [READ]: () => [], [READ_LINKS]: () => [] }
  answer.mockImplementation((request) => base[request.replace(/gt\.[^&]+/, 'gt.*')]?.())
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'clipboard')
})

function open(userId = person(1)) {
  const queryClient = createQueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <FamilySection userId={userId} />
    </QueryClientProvider>,
  )
  return queryClient
}

const creations = () => answer.mock.calls.filter(([request]) => request === CREATE)
const nameField = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Nom du groupe' })
const members = () => screen.getAllByRole('listitem').map((item) => item.textContent)

async function create(name: string) {
  fireEvent.change(await nameField(), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Créer le groupe' }))
}

test('sans groupe, explique quoi faire', async () => {
  open()
  await nameField()
  screen.getByText(/Un groupe réunit jusqu’à 6 proches/)
  screen.getByText(/Lui demander un lien d’invitation/)
  screen.getByRole('button', { name: 'Créer le groupe' })
})

test('créer un groupe : on en devient le propriétaire', async () => {
  base[CREATE] = () => {
    base[READ] = () => [family(1)]
    return 'ffffffff-0000-0000-0000-000000000000'
  }
  open()
  await create('  Famille Exemple ')

  const message = await screen.findByText('Le groupe est créé.')
  expect(document.activeElement).toBe(message)
  screen.getByRole('heading', { name: 'Famille Exemple' })
  expect(members()).toEqual(['Exemple 1 (moi)Propriétaire du groupe'])
  screen.getByText('Il reste 5 places sur 6.')
  expect(creations()).toEqual([[CREATE, { name: 'Famille Exemple' }]])
})

test.each(['', '   '])('un nom vide (« %s ») est refusé', async (name) => {
  open()
  await create(name)
  await Promise.resolve()
  expect(creations()).toEqual([])
  expect((await nameField()).value).toBe('')
})

test('un double clic crée un seul groupe', async () => {
  let finish: (id: string) => void = () => undefined
  base[CREATE] = () => new Promise<string>((resolve) => (finish = resolve))
  open()
  await create('Famille Exemple')
  // Tout de suite, puis une fois l'attente affichée.
  fireEvent.click(screen.getByRole('button', { name: 'Créer le groupe' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Création…' }))

  await waitFor(() => expect(creations()).toHaveLength(1))
  base[READ] = () => [family(1)]
  finish('ffffffff-0000-0000-0000-000000000000')
  await screen.findByText('Le groupe est créé.')
  expect(creations()).toHaveLength(1)
})

test('coupure avant la base : le nom reste écrit, et on peut réessayer', async () => {
  base[CREATE] = cutOff
  open()
  await create('Famille Exemple')
  await screen.findByText(/La création du groupe n’est pas confirmée/)
  expect((await nameField()).value).toBe('Famille Exemple')

  base[CREATE] = () => {
    base[READ] = () => [family(1)]
  }
  fireEvent.click(screen.getByRole('button', { name: 'Créer le groupe' }))
  await screen.findByText('Le groupe est créé.')
})

/** Hors ligne, relire la base prend plusieurs secondes. */
const noAnswer = () => new Promise(() => undefined)

test('sans réseau : le dit sans attendre la relecture, pour créer, quitter et inviter', async () => {
  const stopAfter = (request: string) => {
    base[request] = () => {
      base[READ] = noAnswer
      base[READ_LINKS] = noAnswer
      return cutOff()
    }
  }
  stopAfter(CREATE)
  open()
  await create('Famille Exemple')
  await screen.findByText(/La création du groupe n’est pas confirmée/)

  cleanup()
  base[READ] = () => [family(2)]
  stopAfter(LEAVE)
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  press('Quitter le groupe')
  await screen.findByText(/Le changement n’est pas confirmé/)

  cleanup()
  base[READ] = () => [family(2)]
  base[READ_LINKS] = () => []
  stopAfter(CREATE_LINK)
  open()
  fireEvent.click(await inviteButton())
  await screen.findByText(/Le lien n’a pas pu être créé/)
})

test('coupure après la création : le groupe créé apparaît', async () => {
  base[CREATE] = () => {
    base[READ] = () => [family(1)]
    return cutOff()
  }
  open()
  await create('Famille Exemple')
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  expect(screen.queryByText(/n’est pas confirmée/)).toBeNull()
})

test.each([
  ['Famille Exemple', 'Le groupe est créé.'],
  ['Autre nom', 'Ce compte a déjà un groupe. Le voici.'],
])('groupe déjà en base, nom demandé « %s » : « %s »', async (name, message) => {
  base[CREATE] = () => {
    base[READ] = () => [family(1)]
    return failure('ALREADY_IN_FAMILY', 400)
  }
  open()
  await create(name)
  await screen.findByText(message)
  screen.getByRole('heading', { name: 'Famille Exemple' })
})

test('accord retiré sur un autre appareil : relit toutes les données de la personne', async () => {
  base[CREATE] = () => failure('CONSENT_REQUIRED', 400)
  const queryClient = open()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  await create('Famille Exemple')
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['personal', person(1)] }))
})

test.each([
  [1, 'Il reste 5 places sur 6.'],
  [5, 'Il reste 1 place sur 6.'],
  [6, 'Le groupe est complet, avec 6 membres.'],
])('avec %i membre(s) : « %s »', async (size, text) => {
  base[READ] = () => [family(size)]
  open()
  await screen.findByText(text)
  expect(members()).toHaveLength(size)
})

test('un membre voit les autres et qui est propriétaire', async () => {
  base[READ] = () => [family(3)]
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  expect(members()).toEqual(['Exemple 1Propriétaire du groupe', 'Exemple 2 (moi)', 'Exemple 3'])
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('base en panne : ne propose pas de créer un groupe, et permet de réessayer', async () => {
  base[READ] = () => failure('42501', 403)
  open()
  await screen.findByText('Impossible de lire le groupe pour le moment.')
  expect(screen.queryByRole('textbox')).toBeNull()

  base[READ] = () => [family(2)]
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
})

test('si la mise à jour échoue, garde la liste et le dit', async () => {
  base[READ] = () => [family(2)]
  const queryClient = open()
  await screen.findByRole('heading', { name: 'Famille Exemple' })

  base[READ] = () => failure('42501', 403)
  await queryClient.invalidateQueries()
  await screen.findByText(/Cette liste n’a pas pu être mise à jour/)
  expect(members()).toHaveLength(2)
})

const sentLink = (n: number) => ({ id: `lien-${n}`, expires_at: `2027-02-0${n}T12:00:00+00:00` })
const requests = (name: string) => answer.mock.calls.filter(([request]) => request === name)
const inviteButton = () => screen.findByRole('button', { name: 'Inviter un proche' })

test('inviter : crée un lien et ouvre tout de suite le menu de partage', async () => {
  const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue()
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  base[READ] = () => [family(2)]
  base[CREATE_LINK] = () => TOKEN
  open()
  const button = await inviteButton()
  fireEvent.click(button)
  fireEvent.click(button)

  const message = await screen.findByText('Le lien est prêt.')
  expect(document.activeElement).toBe(message)
  expect(requests(CREATE_LINK)).toEqual([[CREATE_LINK, { family_id: FAMILY_ID }]])
  const shared = { text: 'Invitation au groupe « Famille Exemple » sur Ramadan en famille :', url: LINK }
  expect(share.mock.calls).toEqual([[shared]])

  fireEvent.click(screen.getByRole('button', { name: 'Partager le lien' }))
  expect(share.mock.calls).toEqual([[shared], [shared]])
  expect(requests(CREATE_LINK)).toHaveLength(1)
})

test('sans menu de partage, le lien se copie', async () => {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  base[READ] = () => [family(1)]
  base[CREATE_LINK] = () => TOKEN
  open()
  fireEvent.click(await inviteButton())
  fireEvent.click(await screen.findByRole('button', { name: 'Copier le lien' }))

  await screen.findByText(/^Lien copié\./)
  expect(writeText).toHaveBeenCalledWith(LINK)
  expect(screen.queryByRole('button', { name: 'Partager le lien' })).toBeNull()
})

test('si le lien n’est pas créé, le dit et permet de réessayer', async () => {
  base[READ] = () => [family(1)]
  base[CREATE_LINK] = cutOff
  open()
  fireEvent.click(await inviteButton())
  await screen.findByText(/Le lien n’a pas pu être créé/)

  base[CREATE_LINK] = () => TOKEN
  fireEvent.click(await inviteButton())
  await screen.findByText('Le lien est prêt.')
})

test('annuler tous les liens envoyés', async () => {
  base[READ] = () => [family(2)]
  base[READ_LINKS] = () => [sentLink(9), sentLink(8)]
  base[REVOKE_LINK] = () => null
  open()
  fireEvent.click(await screen.findByText('Annuler les liens envoyés'))
  screen.getByText(/2 liens marchent encore, le dernier jusqu’au 9 février/)
  fireEvent.click(screen.getByRole('button', { name: 'Annuler les liens' }))

  const message = await screen.findByText('Les liens envoyés sont annulés.')
  expect(document.activeElement).toBe(message)
  expect(requests(REVOKE_LINK).map(([, body]) => body)).toEqual([
    { invitation_id: 'lien-9' },
    { invitation_id: 'lien-8' },
  ])
  expect(screen.queryByText('Annuler les liens envoyés')).toBeNull()
  expect(members()).toHaveLength(2)
})

test('si l’annulation échoue, le dit et garde le bouton', async () => {
  base[READ] = () => [family(2)]
  base[READ_LINKS] = () => [sentLink(8)]
  base[REVOKE_LINK] = failure
  open()
  fireEvent.click(await screen.findByText('Annuler les liens envoyés'))
  fireEvent.click(screen.getByRole('button', { name: 'Annuler les liens' }))

  await screen.findByText(/L’annulation n’est pas confirmée/)
  screen.getByText(/Un lien marche encore, jusqu’au 8 février/)
})

test('groupe complet : pas de nouveau lien', async () => {
  base[READ] = () => [family(6)]
  open()
  await screen.findByText('Il n’y a plus de place dans le groupe.')
  expect(screen.queryByRole('button', { name: 'Inviter un proche' })).toBeNull()
})

test('un simple membre n’invite pas : il sait à qui demander', async () => {
  base[READ] = () => [family(3)]
  open(person(2))
  await screen.findByText('Pour inviter un proche, demander à Exemple 1.')
  expect(screen.queryByRole('button', { name: 'Inviter un proche' })).toBeNull()
  expect(answer.mock.calls.some(([request]) => request.includes('invitations'))).toBe(false)
})

const LEAVE = 'POST /rest/v1/rpc/leave_family'
const REMOVE = 'POST /rest/v1/rpc/remove_member'
const TRANSFER = 'POST /rest/v1/rpc/transfer_family'
const DELETE = 'POST /rest/v1/rpc/delete_family'
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const without = (n: number) => {
  const all = family(3)
  return { ...all, family_members: all.family_members.filter(({ user_id }) => user_id !== person(n)) }
}

test('un membre quitte le groupe : il ne voit plus rien, même si la relecture échoue', async () => {
  base[READ] = () => [family(3)]
  base[LEAVE] = () => {
    base[READ] = failure
    return null
  }
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  expect(screen.queryByText('Gérer le groupe')).toBeNull()
  fireEvent.click(screen.getByText('Quitter le groupe', { selector: 'summary' }))
  const button = screen.getByRole('button', { name: 'Quitter le groupe' })
  fireEvent.click(button)
  fireEvent.click(button)

  const message = await screen.findByText(/^Le départ est enregistré/)
  expect(document.activeElement).toBe(message)
  expect(screen.queryByText('Famille Exemple')).toBeNull()
  expect(screen.queryByText('Exemple 1')).toBeNull()
  await nameField()
  expect(requests(LEAVE)).toEqual([[LEAVE, { family_id: FAMILY_ID }]])
})

test('le propriétaire retire un membre, puis un autre', async () => {
  const warn = vi.spyOn(console, 'error')
  base[READ] = () => [family(3)]
  base[CREATE_LINK] = () => TOKEN
  open()
  fireEvent.click(await inviteButton())
  await screen.findByText('Le lien est prêt.')

  base[REMOVE] = () => {
    base[READ] = () => [without(2)]
    return null
  }
  fireEvent.click(screen.getByText('Retirer un membre'))
  const choice = (name: string) => screen.getAllByRole<HTMLInputElement>('radio', { name })[0]!
  expect(screen.queryAllByRole('radio', { name: 'Exemple 1' })).toEqual([])
  fireEvent.click(choice('Exemple 2'))
  press('Retirer Exemple 2')

  const message = await screen.findByText('Exemple 2 ne fait plus partie du groupe.')
  expect(document.activeElement).toBe(message)
  expect(members()).toEqual(['Exemple 1 (moi)Propriétaire du groupe', 'Exemple 3'])
  expect(requests(REMOVE)).toEqual([[REMOVE, { family_id: FAMILY_ID, user_id: person(2) }]])
  // Le lien préparé avant est annulé par la base : il n'est plus proposé.
  expect(screen.queryByText('Le lien est prêt.')).toBeNull()
  expect(screen.getByText('Retirer un membre').closest('details')?.open).toBe(false)

  base[REMOVE] = () => {
    base[READ] = () => [family(1)]
    return null
  }
  fireEvent.click(choice('Exemple 3'))
  press('Retirer Exemple 3')
  const next = await screen.findByText('Exemple 3 ne fait plus partie du groupe.')
  expect(document.activeElement).toBe(next)
  screen.getByText('Pour quitter le groupe, il faut le supprimer.')
  expect(screen.queryByText('Retirer un membre')).toBeNull()
  expect(warn).not.toHaveBeenCalled()
})

test('sans personne choisie, rien ne part', async () => {
  base[READ] = () => [family(2)]
  open()
  fireEvent.click(await screen.findByText('Retirer un membre'))
  screen.getAllByRole('button', { name: 'Continuer' }).forEach((button) => fireEvent.click(button))
  await Promise.resolve()
  expect(requests(REMOVE).concat(requests(TRANSFER))).toEqual([])
})

test('donner le groupe : la personne n’a plus que les droits d’un membre', async () => {
  base[READ] = () => [family(2)]
  base[TRANSFER] = () => {
    base[READ] = () => [{ ...family(2), owner_id: person(2) }]
    return null
  }
  open()
  fireEvent.click(await screen.findByText('Donner le groupe à un autre membre'))
  fireEvent.click(screen.getAllByRole('radio', { name: 'Exemple 2' })[1]!)
  press('Donner le groupe à Exemple 2')

  await screen.findByText('Exemple 2 est maintenant propriétaire du groupe.')
  expect(requests(TRANSFER)).toEqual([[TRANSFER, { family_id: FAMILY_ID, new_owner_id: person(2) }]])
  expect(members()).toEqual(['Exemple 1 (moi)', 'Exemple 2Propriétaire du groupe'])
  screen.getByText('Pour inviter un proche, demander à Exemple 2.')
  screen.getByRole('button', { name: 'Quitter le groupe' })
  expect(screen.queryByText('Supprimer le groupe')).toBeNull()
})

test('supprimer le groupe, puis en créer un autre', async () => {
  base[READ] = () => [family(1)]
  base[DELETE] = () => {
    base[READ] = () => []
    return null
  }
  open()
  fireEvent.click(await screen.findByText('Supprimer le groupe'))
  press('Supprimer définitivement')
  await screen.findByText('Le groupe est supprimé.')
  expect(requests(DELETE)).toEqual([[DELETE, { family_id: FAMILY_ID }]])

  base[CREATE] = () => {
    base[READ] = () => [family(1, 'Nouveau')]
  }
  await create('Nouveau')
  await screen.findByText('Le groupe est créé.')
  expect(screen.queryByText('Le groupe est supprimé.')).toBeNull()
})

test('coupure : le changement n’est pas confirmé, et on peut réessayer', async () => {
  base[READ] = () => [family(2)]
  base[LEAVE] = cutOff
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  press('Quitter le groupe')
  await screen.findByText(/Le changement n’est pas confirmé/)
  expect(members()).toHaveLength(2)

  base[LEAVE] = () => null
  press('Quitter le groupe')
  await screen.findByText(/^Le départ est enregistré/)
})

test('coupure après le départ : le groupe disparaît quand même', async () => {
  base[READ] = () => [family(2)]
  base[LEAVE] = () => {
    base[READ] = () => []
    return cutOff()
  }
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  press('Quitter le groupe')
  await screen.findByText('Ce compte n’a plus de groupe.')
  expect(screen.queryByText('Famille Exemple')).toBeNull()
})

test('devenu propriétaire entre-temps : le départ est refusé, et les bons choix s’affichent', async () => {
  base[READ] = () => [family(2)]
  base[LEAVE] = () => {
    base[READ] = () => [{ ...family(2), owner_id: person(2) }]
    return failure('OWNER_CANNOT_LEAVE', 400)
  }
  open(person(2))
  await screen.findByRole('heading', { name: 'Famille Exemple' })
  press('Quitter le groupe')
  await screen.findByText(/il faut d’abord le donner à un autre membre/)
  expect(members()).toHaveLength(2)
})
