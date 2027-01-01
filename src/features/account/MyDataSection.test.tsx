import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answer, failure } from '../../lib/fakeSupabase'
import { createQueryClient } from '../../lib/queryClient'
import { MyDataSection } from './MyDataSection'

vi.mock('../../lib/supabase', () => import('../../lib/fakeSupabase'))

const EXPORT = 'POST /rest/v1/rpc/export_my_data'
const FILE_NAME = 'mes-donnees-ramadan-en-famille.txt'
const data = { prénom: 'Exemple', accords: [{ type: 'account' }], 'repas à préparer': [] }

const createObjectURL = vi.fn<(file: File) => string>(() => 'blob:exemple')
const share = vi.fn<(data: ShareData) => Promise<void>>()
let downloaded: string[] = []

beforeEach(() => {
  downloaded = []
  answer.mockImplementation((request) => (request === EXPORT ? data : undefined))
  Object.assign(URL, { createObjectURL })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloaded.push(this.download)
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  share.mockReset()
  Reflect.deleteProperty(navigator, 'standalone')
  Reflect.deleteProperty(navigator, 'share')
})

function prepare() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MyDataSection />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Télécharger mes données' }))
}

test('télécharge un fichier lisible avec toutes les données reçues', async () => {
  prepare()
  const message = await screen.findByText(/^Le fichier est téléchargé\./)
  expect(document.activeElement).toBe(message)
  expect(downloaded).toEqual([FILE_NAME])

  const file = createObjectURL.mock.calls[0]![0]
  expect(JSON.parse((await file.text()).replace('\uFEFF', ''))).toEqual(data)
  // La marque qui dit à un iPhone comment lire les accents.
  expect([...new Uint8Array(await file.arrayBuffer())].slice(0, 3)).toEqual([0xef, 0xbb, 0xbf])
  expect(screen.queryByRole('button', { name: 'Enregistrer le fichier' })).toBeNull()
})

test('un double appui ne prépare qu’un seul fichier', async () => {
  prepare()
  fireEvent.click(screen.getByRole('button'))
  await screen.findByText(/^Le fichier est téléchargé\./)
  expect(answer).toHaveBeenCalledOnce()
  expect(downloaded).toHaveLength(1)
})

test('application installée sur iPhone : un deuxième appui ouvre le menu de partage', async () => {
  Object.assign(navigator, { standalone: true, share })
  share.mockResolvedValue()
  prepare()
  await screen.findByText(/^Le fichier est prêt\./)
  expect(downloaded).toEqual([])
  expect(share).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le fichier' }))
  await waitFor(() => expect(share).toHaveBeenCalledOnce())
  expect(share.mock.calls[0]![0].files![0]!.name).toBe(FILE_NAME)
  expect(screen.getByRole('alert').textContent).toBe('')
})

test('si le menu de partage ne marche pas, le dit', async () => {
  Object.assign(navigator, { standalone: true, share })
  share.mockRejectedValue(new DOMException('Exemple', 'NotAllowedError'))
  prepare()
  fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer le fichier' }))
  await screen.findByText(/^Le fichier n’a pas pu être enregistré\./)
})

test('base en panne : le dit, puis permet de réessayer', async () => {
  answer.mockImplementation(() => failure())
  prepare()
  await screen.findByText(/^Le fichier n’a pas pu être préparé\./)
  expect(downloaded).toEqual([])

  answer.mockImplementation(() => data)
  fireEvent.click(screen.getByRole('button', { name: 'Télécharger mes données' }))
  await screen.findByText(/^Le fichier est téléchargé\./)
  expect(screen.getByRole('alert').textContent).toBe('')
})
