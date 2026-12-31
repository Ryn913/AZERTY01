import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../lib/queryClient'
import { TodayContent } from './TodayContent'

vi.mock('../features/daily-content/DailyContentCard', () => ({
  DailyContentCard: ({ day }: { day: number }) => <p>Fiche {day}</p>,
}))
vi.mock('./ServerStatus', () => ({ ServerStatus: () => <p>État du serveur</p> }))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
})

function renderAt(time: string, startShift = 0, timeZone = 'Europe/Paris') {
  vi.setSystemTime(time)
  const city = { name: 'EXEMPLE', region: '', country: 'FR', latitude: 0, longitude: 0, timeZone }
  localStorage.setItem('ramadan:city', JSON.stringify(city))
  localStorage.setItem('ramadan:settings', JSON.stringify({ startShift }))
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TodayContent />
    </QueryClientProvider>,
  )
}

test.each([
  ['un jour avant', -1, 'Fiche 4'],
  ['à la date annoncée', 0, 'Fiche 3'],
  ['un jour après', 1, 'Fiche 2'],
])('suit la date de début choisie : %s', (_name, startShift, card) => {
  renderAt('2027-02-10T12:00:00Z', startShift)
  expect(screen.getByText(card)).toBeTruthy()
  expect(screen.queryByText('État du serveur')).toBeNull()
})

test('suit le jour de la ville, pas celui de l’appareil', () => {
  renderAt('2027-02-10T12:00:00Z', 0, 'Pacific/Auckland')
  expect(screen.getByText('Fiche 4')).toBeTruthy()
})

test.each([
  ['2027-02-07T12:00:00Z', 0, 'Chaque jour à partir du lundi 8 février'],
  ['2027-02-08T12:00:00Z', 1, 'Chaque jour à partir du mardi 9 février'],
  ['2027-03-10T12:00:00Z', 0, 'Les fiches de ce Ramadan sont terminées.'],
])('hors du Ramadan (%s, décalage %i), aucune fiche', (time, startShift, message) => {
  renderAt(time, startShift)
  expect(screen.getByText(message, { exact: false })).toBeTruthy()
  expect(screen.queryByText(/^Fiche/)).toBeNull()
  expect(screen.getByText('État du serveur')).toBeTruthy()
})

test('sans ville choisie, la fiche s’affiche quand même', () => {
  vi.setSystemTime('2027-02-10T12:00:00Z')
  render(<TodayContent />)
  expect(screen.getByText('Fiche 3')).toBeTruthy()
})
