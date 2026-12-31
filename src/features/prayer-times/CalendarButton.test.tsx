import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CalendarButton } from './CalendarButton'
import type { City } from './city'
import { getDayTimes } from './prayerTimes'
import { DEFAULT_SETTINGS } from './settings'

const paris: City = {
  name: 'Paris',
  country: 'FR',
  latitude: 48.85,
  longitude: 2.35,
  timeZone: 'Europe/Paris',
}
const days = [{ date: '2027-02-08', times: getDayTimes(paris, '2027-02-08', DEFAULT_SETTINGS) }]

const createObjectURL = vi.fn<(file: File) => string>(() => 'blob:exemple')
const share = vi.fn<(data: ShareData) => Promise<void>>()
let downloaded: string[] = []

beforeEach(() => {
  downloaded = []
  createObjectURL.mockClear()
  share.mockReset()
  Object.assign(URL, { createObjectURL })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloaded.push(this.download)
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'standalone')
  Reflect.deleteProperty(navigator, 'share')
})

function installOnIphone() {
  Object.assign(navigator, { standalone: true, share })
}

function clickButton() {
  render(<CalendarButton city={paris} days={days} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter au calendrier' }))
}

test('dans un navigateur, télécharge le fichier et dit quoi faire', async () => {
  clickButton()

  expect(await screen.findByText(/^Fichier créé/)).toBeTruthy()
  expect(downloaded).toEqual(['ramadan.ics'])
  const file = createObjectURL.mock.calls[0]?.[0]
  expect(file?.type).toBe('text/calendar')
  expect(file?.size).toBeGreaterThan(500)
})

test('dans l’application installée sur iPhone, ouvre le menu de partage sans rien télécharger', async () => {
  installOnIphone()
  share.mockResolvedValue()
  clickButton()

  await waitFor(() => expect(share).toHaveBeenCalledOnce())
  expect(share.mock.calls[0]?.[0].files?.map(({ name, type }) => [name, type])).toEqual([
    ['ramadan.ics', 'text/calendar'],
  ])
  expect(downloaded).toEqual([])
})

test('fermer le menu de partage n’affiche pas d’erreur', async () => {
  installOnIphone()
  share.mockRejectedValue(new DOMException('fermé', 'AbortError'))
  clickButton()

  await waitFor(() => expect(share).toHaveBeenCalledOnce())
  await Promise.resolve()
  expect(screen.queryByText(/n’a pas pu/)).toBeNull()
})

test('si le partage échoue, explique quoi faire', async () => {
  installOnIphone()
  share.mockRejectedValue(new DOMException('refusé', 'NotAllowedError'))
  clickButton()

  expect(await screen.findByText(/^Le fichier n’a pas pu être partagé/)).toBeTruthy()
})
