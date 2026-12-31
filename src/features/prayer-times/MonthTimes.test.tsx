import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { City } from './city'
import { MonthTimes } from './MonthTimes'
import { getRamadanDays, RAMADAN_START } from './ramadan'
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
  render(<MonthTimes city={city} settings={DEFAULT_SETTINGS} />)
}

/** Lignes des jours : le jour, puis ses horaires. */
const dayRows = () =>
  screen
    .getAllByRole('row')
    .filter((row) => within(row).queryByRole('rowheader', { name: /\d$/ }) && row.querySelector('td'))
const cells = (row: HTMLElement) => [...row.children].map((cell) => cell.textContent)
const currentRows = () => dayRows().filter((row) => row.getAttribute('aria-current') === 'date')

test('affiche les 30 jours, du premier au dernier', () => {
  renderAt('2027-01-15T12:00:00+01:00')

  expect(screen.getByText(/du lundi 8 février au mardi 9 mars 2027/)).toBeTruthy()
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(
    expect.arrayContaining(['Jour', 'Suhoor', 'Fajr', 'Dhuhr', 'Asr', 'Iftar', 'Isha']),
  )
  expect(screen.getByText('février 2027')).toBeTruthy()
  expect(screen.getByText('mars 2027')).toBeTruthy()

  const rows = dayRows().map(cells)
  expect(rows).toHaveLength(30)
  expect(rows[0]).toEqual(['lun. 8', '06:14', '06:24', '13:05', '15:34', '17:59', '19:47'])
  expect(rows[29]?.[0]).toBe('mar. 9')
})

test('les horaires sont les mêmes que sur l’écran « Aujourd’hui », chaque jour', () => {
  renderAt('2027-01-15T12:00:00+01:00')
  const month = dayRows().map((row) => cells(row).slice(1))
  cleanup()

  const today = getRamadanDays(RAMADAN_START).map((date) => {
    vi.setSystemTime(new Date(`${date}T12:00:00+01:00`))
    render(<TodayTimes city={paris} settings={DEFAULT_SETTINGS} />)
    const times = screen.getAllByRole('listitem').map((row) => row.lastChild?.textContent)
    cleanup()
    return times
  })
  expect(month).toHaveLength(30)
  expect(month).toEqual(today)
})

test('repère le jour actuel et change de ligne à minuit', () => {
  renderAt('2027-02-28T23:59:58+01:00')
  expect(currentRows().map((row) => cells(row)[0])).toEqual(['dim. 28'])

  const link = screen.getByRole('link', { name: 'Aller à aujourd’hui' })
  expect(link.getAttribute('href')).toBe(`#${currentRows()[0]?.id}`)

  act(() => vi.advanceTimersByTime(2000))
  expect(currentRows().map((row) => cells(row)[0])).toEqual(['lun. 1'])
})

test('suit le jour de la ville, pas celui de l’appareil', () => {
  // À Paris, on est encore le 20 février.
  renderAt('2027-02-20T20:00:00+01:00', {
    name: 'Nouméa',
    country: 'NC',
    latitude: -22.27,
    longitude: 166.45,
    timeZone: 'Pacific/Noumea',
  })
  expect(currentRows().map((row) => cells(row)[0])).toEqual(['dim. 21'])
})

test.each(['2027-02-07T12:00:00+01:00', '2027-03-10T12:00:00+01:00'])(
  'hors des 30 jours (%s), aucun jour n’est repéré',
  (now) => {
    renderAt(now)
    expect(currentRows()).toEqual([])
    expect(screen.queryByRole('link', { name: 'Aller à aujourd’hui' })).toBeNull()
  },
)

test('explique les jours sans horaires, dans le grand Nord', () => {
  renderAt('2027-01-15T12:00:00+01:00', {
    name: 'Longyearbyen',
    country: 'SJ',
    latitude: 78.22,
    longitude: 15.65,
    timeZone: 'Arctic/Longyearbyen',
  })
  const rows = dayRows().map(cells)
  expect(rows).toHaveLength(30)
  expect(rows[0]).toEqual(['lun. 8', expect.stringMatching(/^Pas d’horaires/)])
  expect(rows[29]).toHaveLength(7)
})
