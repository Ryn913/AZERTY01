import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from './App'

// Chaque réglage est changé dans l'écran Réglages, puis lu sur Aujourd'hui et sur Mois.

const cityList = [
  'Paris\tFR\t75\t48.85\t2.35\tEurope/Paris\t',
  'Saint-Denis\tRE\t\t-20.88\t55.45\tIndian/Reunion\t',
].join('\n')

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(cityList))
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-08T12:00:00+01:00') })
  localStorage.setItem(
    'ramadan:city',
    JSON.stringify({
      name: 'Paris',
      region: '75',
      country: 'FR',
      latitude: 48.85,
      longitude: 2.35,
      timeZone: 'Europe/Paris',
    }),
  )
  openApp()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function openApp() {
  render(
    <MemoryRouter initialEntries={['/reglages']}>
      <App />
    </MemoryRouter>,
  )
}

const main = () => within(screen.getByRole('main'))
const goTo = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('navigation', { name: 'Navigation principale' })).getByRole('link', {
      name,
    }),
  )

function choose(name: string, value: string) {
  goTo('Réglages')
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
}

/** Horaires du 8 février : suhoor, Fajr, Dhuhr, Asr, iftar, Isha. */
function todayTimes() {
  goTo('Aujourd’hui')
  return main()
    .getAllByRole('listitem')
    .map((row) => row.lastChild?.textContent)
    .join(' ')
}

const monthRows = () =>
  main()
    .getAllByRole('row')
    .map((row) => [...row.children].map((cell) => cell.textContent))
    .filter((cells) => cells.length === 7 && cells[0] !== 'Jour')

function monthTimes() {
  goTo('Mois')
  const day = monthRows().find((cells) => cells[0] === 'lun. 8')
  return day?.slice(1).join(' ')
}

const original = '06:14 06:24 13:05 15:34 17:59 19:47'

test('sans changement, les deux écrans montrent les horaires d’origine', () => {
  expect(todayTimes()).toBe(original)
  expect(monthTimes()).toBe(original)
})

test.each([
  // Fajr et Isha vérifiés avec api.aladhan.com pour chaque méthode, à 1 minute près.
  ['Méthode de calcul', 'angle12', '06:50 07:00 13:05 15:34 17:59 19:10'],
  ['Méthode de calcul', 'angle15', '06:32 06:42 13:05 15:34 17:59 19:28'],
  ['Méthode de calcul', 'algeria', '06:14 06:24 13:05 15:34 17:59 19:41'],
  ['Méthode de calcul', 'morocco', '06:08 06:18 13:05 15:34 17:59 19:41'],
  ['Méthode de calcul', 'tunisia', '06:14 06:24 13:05 15:34 17:59 19:47'],
  ['Fin du suhoor', '0', '06:24 06:24 13:05 15:34 17:59 19:47'],
  ['Fin du suhoor', '30', '05:54 06:24 13:05 15:34 17:59 19:47'],
  ['Fajr', '-3', '06:11 06:21 13:05 15:34 17:59 19:47'],
  ['Dhuhr', '5', '06:14 06:24 13:10 15:34 17:59 19:47'],
  ['Asr', '2', '06:14 06:24 13:05 15:36 17:59 19:47'],
  ['Iftar (Maghrib)', '3', '06:14 06:24 13:05 15:34 18:02 19:47'],
  ['Isha', '-30', '06:14 06:24 13:05 15:34 17:59 19:17'],
])('%s, choix « %s » : les deux écrans changent, même après réouverture', (name, value, expected) => {
  choose(name, value)
  expect(todayTimes()).toBe(expected)
  expect(monthTimes()).toBe(expected)

  cleanup()
  openApp()
  expect(todayTimes()).toBe(expected)
  expect(monthTimes()).toBe(expected)
})

test('plusieurs réglages s’ajoutent', () => {
  choose('Méthode de calcul', 'angle12')
  choose('Fajr', '2')
  choose('Isha', '4')
  choose('Fin du suhoor', '15')
  const expected = '06:47 07:02 13:05 15:34 17:59 19:14'
  expect(todayTimes()).toBe(expected)
  expect(monthTimes()).toBe(expected)
})

test('le compte à rebours suit les minutes réglées', () => {
  vi.setSystemTime(new Date('2027-02-08T13:06:00+01:00'))
  const next = () => screen.getByRole('region', { name: 'Prochain horaire' }).textContent
  goTo('Aujourd’hui')
  expect(next()).toMatch(/^Asr/)

  choose('Dhuhr', '5')
  goTo('Aujourd’hui')
  expect(next()).toMatch(/^Dhuhr13:10dans [34] min/)
})

describe('premier jour du Ramadan', () => {
  test.each([
    ['-1', 'du dimanche 7 février au lundi 8 mars 2027', 'dim. 7', 'lun. 8'],
    ['1', 'du mardi 9 février au mercredi 10 mars 2027', 'mar. 9', 'mer. 10'],
  ])('décalage de %s jour : le mois va %s', (shift, period, first, last) => {
    choose('Premier jour du Ramadan', shift)
    goTo('Mois')

    expect(screen.getByText(new RegExp(period))).toBeTruthy()
    const rows = monthRows()
    expect(rows).toHaveLength(30)
    expect([rows[0]?.[0], rows[29]?.[0]]).toEqual([first, last])
    // Décaler le début ne change pas les horaires d'un jour donné.
    expect(todayTimes()).toBe(original)
  })
})

test('changer de ville met à jour les deux écrans et garde les réglages', async () => {
  choose('Dhuhr', '5')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'saint denis' } })
  fireEvent.click(await screen.findByRole('button', { name: /^Saint-Denis/ }))

  const times = todayTimes()
  expect(main().getByText('Saint-Denis')).toBeTruthy()
  expect(times.split(' ')[2]).toBe('12:37') // Dhuhr à 12:32, plus 5 minutes
  expect(monthTimes()).toBe(times)
})

test('le bouton remet les réglages d’origine, sans changer la ville', () => {
  choose('Méthode de calcul', 'angle12')
  choose('Fin du suhoor', '0')
  choose('Asr', '10')
  choose('Premier jour du Ramadan', '1')
  expect(todayTimes()).not.toBe(original)

  goTo('Réglages')
  fireEvent.click(screen.getByRole('button', { name: 'Remettre les réglages d’origine' }))

  expect(todayTimes()).toBe(original)
  expect(main().getByText('Paris')).toBeTruthy()
  expect(monthTimes()).toBe(original)
  expect(screen.getByText(/du lundi 8 février au mardi 9 mars 2027/)).toBeTruthy()
})
