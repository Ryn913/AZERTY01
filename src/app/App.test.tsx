import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from './App'

// L'écran Réglages charge la liste des villes : inutile ici.
beforeEach(() => {
  vi.stubGlobal('fetch', () => new Promise(() => {}))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const pageTitle = () => screen.getByRole('heading', { level: 1 })
const nav = () => screen.getByRole('navigation', { name: 'Navigation principale' })
const currentLinks = () =>
  within(nav())
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)

describe('navigation', () => {
  test.each([
    ['/', 'Aujourd’hui'],
    ['/mois', 'Mois'],
    ['/famille', 'Ma famille'],
    ['/reglages', 'Réglages'],
  ])('%s ouvre l’écran « %s » et le signale dans la barre', (path, title) => {
    renderAt(path)

    expect(pageTitle().textContent).toBe(title)
    expect(currentLinks()).toEqual([title])
    expect(document.title).toBe(`${title} – Ramadan en famille`)
  })

  test('la barre fait passer d’un écran à l’autre', () => {
    renderAt('/')

    for (const title of ['Mois', 'Ma famille', 'Réglages', 'Aujourd’hui']) {
      fireEvent.click(within(nav()).getByRole('link', { name: title }))
      expect(pageTitle().textContent).toBe(title)
      expect(currentLinks()).toEqual([title])
    }
  })

  test('le focus va sur le titre après un changement d’écran, pas à l’ouverture', () => {
    renderAt('/')
    expect(document.activeElement).toBe(document.body)

    fireEvent.click(within(nav()).getByRole('link', { name: 'Mois' }))
    expect(document.activeElement).toBe(pageTitle())
  })
})

describe('ville enregistrée', () => {
  test.each(['/', '/mois'])('sans ville, %s propose d’en choisir une', (path) => {
    renderAt(path)
    expect(screen.queryByRole('timer')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()

    fireEvent.click(screen.getByRole('link', { name: 'Choisir ma ville' }))
    expect(pageTitle().textContent).toBe('Réglages')
  })

  test('avec une ville, affiche ses horaires du jour et du mois', () => {
    localStorage.setItem(
      'ramadan:city',
      JSON.stringify({
        name: 'Lyon',
        region: '69',
        country: 'FR',
        latitude: 45.75,
        longitude: 4.85,
        timeZone: 'Europe/Paris',
      }),
    )
    renderAt('/')

    expect(screen.getByText('Lyon')).toBeTruthy()
    expect(screen.getByRole('timer')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Choisir ma ville' })).toBeNull()

    fireEvent.click(within(nav()).getByRole('link', { name: 'Mois' }))
    expect(screen.getByText('Lyon')).toBeTruthy()
    expect(screen.getByRole('table')).toBeTruthy()
  })
})

describe('adresse inconnue', () => {
  test('affiche « Page introuvable » et permet de revenir', () => {
    renderAt('/adresse/inconnue')

    expect(pageTitle().textContent).toBe('Page introuvable')
    expect(currentLinks()).toEqual([])

    fireEvent.click(screen.getByRole('link', { name: 'Voir les horaires du jour' }))
    expect(pageTitle().textContent).toBe('Aujourd’hui')
  })
})
