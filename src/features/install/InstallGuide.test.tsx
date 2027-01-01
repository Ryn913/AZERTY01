import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { InstallGuide } from './InstallGuide'
import { InstallLink } from './InstallLink'
import { listenForInstallPrompt } from './installPrompt'

const iphone = (version: string, end: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${end} Mobile/15E148 Safari/604.1`
const SAFARI = iphone('18_7', 'Version/26.2')
const OLD_SAFARI = iphone('15_8', 'Version/15.6')
const CHROME_IPHONE = iphone('18_7', 'CriOS/142.0.0.0')
const FIREFOX_IPHONE = iphone('18_7', 'FxiOS/145.0')
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36'
const COMPUTER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0.0.0 Safari/537.36'

beforeAll(listenForInstallPrompt)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'standalone')
  window.dispatchEvent(new Event('appinstalled'))
})

function open(userAgent: string, element = <InstallGuide />) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Le texte sans les espaces insécables des guillemets. */
const read = (element: Element) => (element.textContent ?? '').replaceAll('\u00a0', ' ')
const steps = () => screen.queryAllByRole('listitem').map(read)
const calendar = () => screen.getByRole('link', { name: 'Ajouter les horaires au calendrier' })

test('Safari sur iPhone : les étapes d’Apple, et le rappel que c’est obligatoire', () => {
  open(SAFARI)

  expect(steps()).toHaveLength(4)
  expect(steps()[0]).toContain('bouton Partager')
  expect(steps()[1]).toContain('« Sur l’écran d’accueil »')
  expect(steps()[2]).toContain('« Ajouter »')
  expect(screen.getByText(/Sur iPhone, c’est obligatoire pour recevoir les rappels/)).toBeTruthy()
  expect(screen.queryByText(/trop ancien/)).toBeNull()
  expect(calendar().getAttribute('href')).toBe('/mois')
})

test('Chrome sur iPhone : ses propres étapes', () => {
  open(CHROME_IPHONE)
  expect(steps()[0]).toContain('à droite de l’adresse')
})

test('iPhone trop ancien : le dit, propose la mise à jour et le calendrier', () => {
  open(OLD_SAFARI)

  expect(screen.getByRole('heading', { name: 'Cet iPhone est trop ancien pour les rappels' })).toBeTruthy()
  expect(screen.getByText(/Il a iOS 15.8. Les rappels demandent iOS 16.4 ou plus/)).toBeTruthy()
  expect(read(document.body)).toContain('« Réglages », « Général », puis « Mise à jour logicielle »')
  expect(screen.queryByText(/obligatoire/)).toBeNull()
  expect(calendar()).toBeTruthy()
  expect(steps()).toHaveLength(4)
})

test('autre navigateur sur iPhone : propose Safari, sans montrer de fausses étapes', () => {
  open(FIREFOX_IPHONE)

  expect(screen.getByText('Pour installer l’application, ouvrir cette page dans Safari.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Copier le lien' })).toBeTruthy()
  expect(steps()).toEqual([])
})

test('ordinateur : donne l’adresse à ouvrir et les deux guides', () => {
  open(COMPUTER)

  expect(screen.getByText('localhost:3000/installer')).toBeTruthy()
  expect(screen.getByText('Sur iPhone, avec Safari')).toBeTruthy()
  expect(screen.getByText('Sur Android, avec Chrome')).toBeTruthy()
})

test('application déjà installée : plus d’étapes, mais le calendrier reste', () => {
  Object.assign(navigator, { standalone: true })
  open(SAFARI)

  expect(screen.getByText('L’application est déjà installée sur cet appareil.')).toBeTruthy()
  expect(steps()).toEqual([])
  expect(calendar()).toBeTruthy()
})

/** Comme Chrome : la proposition peut arriver avant ou après l'ouverture du guide. */
function offerInstall(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn<() => Promise<{ outcome: string }>>(() => Promise.resolve({ outcome }))
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
  act(() => void window.dispatchEvent(event))
  return prompt
}
const installButton = () => screen.queryByRole('button', { name: 'Installer maintenant' })

test('Chrome sur Android : installe avec un bouton, puis dit où trouver l’icône', async () => {
  open(ANDROID)
  expect(installButton()).toBeNull()
  expect(steps()[0]).toContain('menu de Chrome')

  const prompt = offerInstall('accepted')
  fireEvent.click(installButton() as HTMLElement)
  expect(await screen.findByText(/^Installation en cours/)).toBeTruthy()
  expect(prompt).toHaveBeenCalledOnce()
  expect(installButton()).toBeNull()
  expect(steps()).toEqual([])
})

test('Chrome sur Android : après un refus, les étapes restent', async () => {
  offerInstall('dismissed')
  open(ANDROID)
  fireEvent.click(installButton() as HTMLElement)

  await waitFor(() => expect(installButton()).toBeNull())
  expect(screen.queryByText(/^Installation en cours/)).toBeNull()
  expect(steps()).toHaveLength(4)
})

const link = () => screen.queryByRole('link', { name: 'Installer l’application' })

test.each([
  ['iPhone', SAFARI, false, true],
  ['ordinateur', COMPUTER, false, false],
  ['application installée', SAFARI, true, false],
])('écran du jour, %s : lien vers le guide seulement si utile', (_name, userAgent, standalone, isShown) => {
  Object.assign(navigator, { standalone })
  open(userAgent, <InstallLink onPhoneOnly />)
  expect(Boolean(link())).toBe(isShown)
})

test('dans les réglages, le lien existe aussi sur ordinateur', () => {
  open(COMPUTER, <InstallLink />)
  expect(link()?.getAttribute('href')).toBe('/installer')
})
