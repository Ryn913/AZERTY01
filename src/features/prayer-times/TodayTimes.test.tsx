import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { City } from './city'
import { DEFAULT_SETTINGS } from './settings'
import { TodayTimes } from './TodayTimes'

const paris: City = {
  name: 'Paris',
  country: 'FR',
  latitude: 48.85,
  longitude: 2.35,
  timeZone: 'Europe/Paris',
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function renderAt(now: string, city = paris) {
  vi.setSystemTime(new Date(now))
  render(<TodayTimes city={city} settings={DEFAULT_SETTINGS} />)
}

const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000))
const nextBlock = () => screen.getByRole('region', { name: 'Prochain horaire' }).textContent
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent)
const currentRows = () =>
  screen
    .getAllByRole('listitem')
    .filter((row) => row.getAttribute('aria-current') === 'time')
    .map((row) => row.textContent)

test('affiche les horaires du jour et met le prochain en avant', () => {
  renderAt('2027-02-08T17:00:00+01:00')

  expect(screen.getByText(/lundi 8 février 2027/)).toBeTruthy()
  expect(rows()).toEqual([
    'Fin du suhoor 06:14',
    'Fajr 06:24',
    'Dhuhr 13:05',
    'Asr 15:34',
    'Iftar (Maghrib) 17:59',
    'Isha 19:47',
  ])
  expect(nextBlock()).toBe('Iftar (Maghrib)17:59dans 59 min 00 s')
  expect(currentRows()).toEqual(['Iftar (Maghrib) 17:59'])
})

test('le compte à rebours avance, puis passe à l’horaire suivant', () => {
  renderAt('2027-02-08T17:58:50+01:00')
  expect(screen.getByRole('timer').textContent).toBe('dans 10 s')

  wait(9)
  expect(screen.getByRole('timer').textContent).toBe('dans 1 s')

  wait(1)
  expect(nextBlock()).toBe('Isha19:47dans 1 h 48 min 00 s')
  expect(currentRows()).toEqual(['Isha 19:47'])
})

test('après l’Isha annonce demain, et change de jour à minuit', () => {
  renderAt('2027-02-08T23:59:58+01:00')
  expect(nextBlock()).toBe('Fin du suhoor, demain06:12dans 6 h 12 min 02 s')
  expect(currentRows()).toEqual([])

  wait(2)
  expect(screen.getByText(/mardi 9 février 2027/)).toBeTruthy()
  expect(nextBlock()).toBe('Fin du suhoor06:12dans 6 h 12 min 00 s')
  expect(currentRows()).toEqual(['Fin du suhoor 06:12'])
})

test('se recale au réveil du téléphone', () => {
  renderAt('2027-02-08T17:00:00+01:00')

  // Pendant la veille, le temps passe sans que le minuteur tourne.
  vi.setSystemTime(new Date('2027-02-09T12:00:00+01:00'))
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })

  expect(screen.getByText(/mardi 9 février 2027/)).toBeTruthy()
  expect(nextBlock()).toContain('Dhuhr')
})

test('explique l’absence d’horaires quand le soleil ne se lève pas', () => {
  renderAt('2027-01-10T12:00:00+01:00', {
    name: 'Longyearbyen',
    country: 'SJ',
    latitude: 78.22,
    longitude: 15.65,
    timeZone: 'Arctic/Longyearbyen',
  })
  expect(screen.getByText(/ne peuvent pas être calculés/)).toBeTruthy()
  expect(screen.queryByRole('timer')).toBeNull()
})
